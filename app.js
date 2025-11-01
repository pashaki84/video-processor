const express = require('express');
const multer = require('multer');
const ffmpeg = require('fluent-ffmpeg');
const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const TelegramBot = require('node-telegram-bot-api');

const app = express();
const PORT = process.env.PORT || 8080;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// API Token authentication middleware for webhook
app.use('/webhook', (req, res, next) => {
  const token = req.headers['authorization']?.replace('Bearer ', '');
  if (process.env.API_TOKEN && token !== process.env.API_TOKEN) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
});

// Telegram Bot setup
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;
const bot = TELEGRAM_BOT_TOKEN ? new TelegramBot(TELEGRAM_BOT_TOKEN) : null;

// Multer configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = 'uploads/';
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + '-' + file.originalname);
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('video/') || file.mimetype.startsWith('audio/') || file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only video, audio and image files are allowed!'));
    }
  }
});

// Ensure output directory exists
const outputDir = 'output/';
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

// Download video from URL using yt-dlp
function downloadVideo(url) {
  return new Promise((resolve, reject) => {
    const outputPath = `uploads/downloaded-${Date.now()}.%(ext)s`;
    const command = `yt-dlp -f "best[height<=720]" -o "${outputPath}" "${url}"`;
    
    exec(command, (error, stdout, stderr) => {
      if (error) {
        console.error('yt-dlp error:', error);
        reject(error);
        return;
      }
      
      // Find the actual downloaded file
      const files = fs.readdirSync('uploads/').filter(f => f.startsWith('downloaded-'));
      const downloadedFile = files.find(f => f.includes(outputPath.split('/')[1].split('.')[0]));
      
      if (downloadedFile) {
        resolve(`uploads/${downloadedFile}`);
      } else {
        reject(new Error('Downloaded file not found'));
      }
    });
  });
}

// Process video with ffmpeg
function processVideo(videoPath, audioPath, watermarkText, outputPath) {
  return new Promise((resolve, reject) => {
    let command = ffmpeg(videoPath);
    
    // Add audio replacement if provided
    if (audioPath) {
      command = command.input(audioPath);
    }
    
    // Video filters
    let videoFilters = [];
    
    // Add watermark if provided
    if (watermarkText) {
      videoFilters.push(`drawtext=text='${watermarkText}':fontsize=24:fontcolor=white:x=10:y=10:box=1:boxcolor=black@0.5`);
    }
    
    // Apply video filters
    if (videoFilters.length > 0) {
      command = command.videoFilters(videoFilters);
    }
    
    // Audio mapping
    if (audioPath) {
      command = command.audioCodec('aac').map('0:v').map('1:a');
    } else {
      command = command.audioCodec('aac');
    }
    
    command
      .videoCodec('libx264')
      .format('mp4')
      .outputOptions([
        '-preset fast',
        '-crf 23',
        '-movflags +faststart'
      ])
      .output(outputPath)
      .on('start', (commandLine) => {
        console.log('FFmpeg process started:', commandLine);
      })
      .on('progress', (progress) => {
        console.log('Processing: ' + progress.percent + '% done');
      })
      .on('end', () => {
        console.log('Processing finished successfully');
        resolve(outputPath);
      })
      .on('error', (err) => {
        console.error('FFmpeg error:', err);
        reject(err);
      })
      .run();
  });
}

// Send file to Telegram
async function sendToTelegram(filePath, caption = '') {
  if (!bot || !TELEGRAM_CHAT_ID) {
    console.log('Telegram bot not configured');
    return;
  }
  
  try {
    await bot.sendVideo(TELEGRAM_CHAT_ID, filePath, { caption });
    console.log('Video sent to Telegram successfully');
  } catch (error) {
    console.error('Error sending to Telegram:', error);
  }
}

// Clean up files
function cleanupFiles(files) {
  files.forEach(file => {
    if (fs.existsSync(file)) {
      fs.unlinkSync(file);
      console.log(`Deleted: ${file}`);
    }
  });
}

// ========================================
// SLIDESHOW FUNCTIONS
// ========================================

// Shuffle array using Fisher-Yates algorithm for unique ordering
function shuffleArray(array) {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

// Generate animation effects for images
const animationEffects = {
  // Zoom in effect
  zoomIn: (duration) => `zoompan=z='min(zoom+0.0015,1.5)':d=${duration * 25}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1920x1080`,

  // Zoom out effect
  zoomOut: (duration) => `zoompan=z='if(lte(zoom,1.0),1.5,max(1.001,zoom-0.0015))':d=${duration * 25}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1920x1080`,

  // Pan left to right
  panRight: (duration) => `zoompan=z='1.3':d=${duration * 25}:x='iw/2-(iw/zoom/2)+x*2':y='ih/2-(ih/zoom/2)':s=1920x1080`,

  // Pan right to left
  panLeft: (duration) => `zoompan=z='1.3':d=${duration * 25}:x='iw/2-(iw/zoom/2)-x*2':y='ih/2-(ih/zoom/2)':s=1920x1080`,

  // Pan top to bottom
  panDown: (duration) => `zoompan=z='1.3':d=${duration * 25}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)+y*2':s=1920x1080`,

  // Pan bottom to top
  panUp: (duration) => `zoompan=z='1.3':d=${duration * 25}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)-y*2':s=1920x1080`,

  // Diagonal pan (top-left to bottom-right)
  panDiagonal: (duration) => `zoompan=z='1.3':d=${duration * 25}:x='iw/2-(iw/zoom/2)+x*2':y='ih/2-(ih/zoom/2)+y*2':s=1920x1080`,

  // Ken Burns effect (zoom + pan)
  kenBurns: (duration) => `zoompan=z='min(zoom+0.0015,1.5)':d=${duration * 25}:x='iw/2-(iw/zoom/2)+x*1.5':y='ih/2-(ih/zoom/2)+y*1.5':s=1920x1080`,
};

// Get random animation effect
function getRandomEffect(duration = 3) {
  const effects = Object.values(animationEffects);
  const randomEffect = effects[Math.floor(Math.random() * effects.length)];
  return randomEffect(duration);
}

// Create slideshow video from images
function createSlideshow(imagePaths, audioPath, outputPath, options = {}) {
  return new Promise((resolve, reject) => {
    const {
      imageDuration = 3, // seconds per image
      transition = 'fade', // transition type
      transitionDuration = 0.5, // transition duration in seconds
      randomEffects = true,
      fps = 25
    } = options;

    // Build FFmpeg filter complex
    let filterComplex = '';
    const inputs = [];

    // Add all images as inputs
    imagePaths.forEach((imgPath, index) => {
      inputs.push(imgPath);
    });

    // Create video segments with animations
    imagePaths.forEach((imgPath, index) => {
      const effect = randomEffects ? getRandomEffect(imageDuration) : animationEffects.zoomIn(imageDuration);

      filterComplex += `[${index}:v]${effect},format=yuv420p,setpts=PTS-STARTPTS[v${index}];`;
    });

    // Add crossfade transitions between segments
    if (imagePaths.length > 1) {
      let currentStream = '[v0]';

      for (let i = 1; i < imagePaths.length; i++) {
        const offset = i * imageDuration - (i * transitionDuration);

        if (i === 1) {
          filterComplex += `${currentStream}[v${i}]xfade=transition=${transition}:duration=${transitionDuration}:offset=${offset - transitionDuration}[vf${i}];`;
        } else {
          filterComplex += `[vf${i-1}][v${i}]xfade=transition=${transition}:duration=${transitionDuration}:offset=${offset - transitionDuration}[vf${i}];`;
        }

        if (i === imagePaths.length - 1) {
          currentStream = `[vf${i}]`;
        }
      }
    } else {
      filterComplex = filterComplex.slice(0, -1); // Remove last semicolon
    }

    // Start building the FFmpeg command
    let command = ffmpeg();

    // Add image inputs
    imagePaths.forEach(imgPath => {
      command = command.input(imgPath).inputOptions(['-loop 1', `-t ${imageDuration}`]);
    });

    // Add audio if provided
    if (audioPath) {
      command = command.input(audioPath);
    }

    const finalVideoStream = imagePaths.length > 1 ? `[vf${imagePaths.length - 1}]` : '[v0]';

    command
      .complexFilter(filterComplex + finalVideoStream.slice(1, -1))
      .outputOptions([
        '-map', imagePaths.length > 1 ? `[vf${imagePaths.length - 1}]` : '[v0]',
        audioPath ? '-map' : '',
        audioPath ? `${imagePaths.length}:a` : '',
        '-c:v', 'libx264',
        '-preset', 'medium',
        '-crf', '23',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-ar', '44100',
        '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart',
        '-shortest'
      ].filter(opt => opt !== ''))
      .output(outputPath)
      .on('start', (commandLine) => {
        console.log('FFmpeg slideshow started:', commandLine);
      })
      .on('progress', (progress) => {
        console.log(`Slideshow progress: ${progress.percent ? progress.percent.toFixed(2) : 0}%`);
      })
      .on('end', () => {
        console.log('Slideshow created successfully');
        resolve(outputPath);
      })
      .on('error', (err, stdout, stderr) => {
        console.error('FFmpeg slideshow error:', err.message);
        console.error('FFmpeg stderr:', stderr);
        reject(err);
      })
      .run();
  });
}

// Generate multiple unique slideshows with different image orders
async function generateMultipleSlideshows(imagePaths, audioPath, count, outputDir) {
  const results = [];
  const errors = [];

  for (let i = 0; i < count; i++) {
    try {
      console.log(`Generating slideshow ${i + 1}/${count}...`);

      // Shuffle images for unique order
      const shuffledImages = shuffleArray(imagePaths);

      // Generate unique output filename
      const timestamp = Date.now();
      const outputPath = path.join(outputDir, `slideshow-${timestamp}-${i + 1}.mp4`);

      // Create slideshow
      await createSlideshow(shuffledImages, audioPath, outputPath, {
        imageDuration: 3,
        transition: 'fade',
        transitionDuration: 0.5,
        randomEffects: true
      });

      results.push({
        index: i + 1,
        filename: path.basename(outputPath),
        path: outputPath,
        size: fs.statSync(outputPath).size
      });

    } catch (error) {
      console.error(`Error generating slideshow ${i + 1}:`, error);
      errors.push({
        index: i + 1,
        error: error.message
      });
    }
  }

  return { results, errors };
}

// Routes

// Health check
app.get('/', (req, res) => {
  res.json({
    status: 'OK',
    message: 'Video Processing Service is running',
    endpoints: {
      '/process-video': 'POST - Process video with audio replacement and watermark',
      '/create-slideshow': 'POST - Create slideshow from images with audio',
      '/create-multiple-slideshows': 'POST - Create multiple unique slideshows with different image orders',
      '/webhook': 'POST - Webhook endpoint for external services'
    }
  });
});

// Process video endpoint
app.post('/process-video', upload.fields([
  { name: 'video', maxCount: 1 },
  { name: 'audio', maxCount: 1 }
]), async (req, res) => {
  let videoPath = null;
  let audioPath = null;
  let outputPath = null;
  
  try {
    const { videoUrl, watermarkText = '', sendToTelegram: shouldSendToTelegram } = req.body;
    
    // Get video file
    if (req.files?.video) {
      videoPath = req.files.video[0].path;
    } else if (videoUrl) {
      videoPath = await downloadVideo(videoUrl);
    } else {
      return res.status(400).json({ error: 'No video file or URL provided' });
    }
    
    // Get audio file
    if (req.files?.audio) {
      audioPath = req.files.audio[0].path;
    }
    
    // Generate output filename
    const timestamp = Date.now();
    outputPath = `output/processed-${timestamp}.mp4`;
    
    // Process video
    await processVideo(videoPath, audioPath, watermarkText, outputPath);
    
    // Send to Telegram if requested
    if (shouldSendToTelegram === 'true') {
      await sendToTelegram(outputPath, watermarkText ? `Watermark: ${watermarkText}` : '');
    }
    
    // Send response
    res.json({
      success: true,
      message: 'Video processed successfully',
      downloadUrl: `/download/${path.basename(outputPath)}`,
      fileSize: fs.statSync(outputPath).size
    });
    
    // Clean up input files after 5 minutes
    setTimeout(() => {
      const filesToClean = [videoPath, audioPath].filter(Boolean);
      cleanupFiles(filesToClean);
    }, 5 * 60 * 1000);
    
  } catch (error) {
    console.error('Processing error:', error);
    
    // Clean up files on error
    const filesToClean = [videoPath, audioPath, outputPath].filter(Boolean);
    cleanupFiles(filesToClean);
    
    res.status(500).json({
      error: 'Video processing failed',
      message: error.message
    });
  }
});

// Webhook endpoint for external services
app.post('/webhook', async (req, res) => {
  try {
    console.log('Webhook received:', req.body);
    
    const { videoUrl, audioUrl, watermarkText, callbackUrl } = req.body;
    
    if (!videoUrl) {
      return res.status(400).json({ error: 'videoUrl is required' });
    }
    
    // Process asynchronously
    processVideoFromWebhook(videoUrl, audioUrl, watermarkText, callbackUrl);
    
    res.json({
      success: true,
      message: 'Video processing started'
    });
    
  } catch (error) {
    console.error('Webhook error:', error);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

async function processVideoFromWebhook(videoUrl, audioUrl, watermarkText, callbackUrl) {
  let videoPath = null;
  let audioPath = null;
  let outputPath = null;
  
  try {
    // Download video
    videoPath = await downloadVideo(videoUrl);
    
    // Download audio if provided
    if (audioUrl) {
      audioPath = await downloadVideo(audioUrl);
    }
    
    // Process video
    const timestamp = Date.now();
    outputPath = `output/webhook-${timestamp}.mp4`;
    
    await processVideo(videoPath, audioPath, watermarkText, outputPath);
    
    // Send to Telegram
    await sendToTelegram(outputPath, watermarkText ? `Webhook: ${watermarkText}` : 'Processed via webhook');
    
    // Send callback if provided
    if (callbackUrl) {
      // Implementation for callback notification
      console.log(`Would send callback to: ${callbackUrl}`);
    }
    
  } catch (error) {
    console.error('Webhook processing error:', error);
  } finally {
    // Clean up files
    const filesToClean = [videoPath, audioPath].filter(Boolean);
    cleanupFiles(filesToClean);
  }
}

// Create slideshow from images
app.post('/create-slideshow', upload.fields([
  { name: 'images', maxCount: 100 },
  { name: 'audio', maxCount: 1 }
]), async (req, res) => {
  let imagePaths = [];
  let audioPath = null;
  let outputPath = null;

  try {
    const {
      imageDuration = 3,
      transition = 'fade',
      transitionDuration = 0.5,
      randomEffects = 'true',
      sendToTelegram: shouldSendToTelegram
    } = req.body;

    // Validate images
    if (!req.files?.images || req.files.images.length === 0) {
      return res.status(400).json({ error: 'No images provided. Please upload at least one image.' });
    }

    // Get image paths
    imagePaths = req.files.images.map(file => file.path);
    console.log(`Creating slideshow with ${imagePaths.length} images`);

    // Get audio path if provided
    if (req.files?.audio) {
      audioPath = req.files.audio[0].path;
    }

    // Generate output filename
    const timestamp = Date.now();
    outputPath = `output/slideshow-${timestamp}.mp4`;

    // Create slideshow
    await createSlideshow(imagePaths, audioPath, outputPath, {
      imageDuration: parseFloat(imageDuration),
      transition,
      transitionDuration: parseFloat(transitionDuration),
      randomEffects: randomEffects === 'true'
    });

    // Send to Telegram if requested
    if (shouldSendToTelegram === 'true') {
      await sendToTelegram(outputPath, `Slideshow with ${imagePaths.length} images`);
    }

    // Send response
    res.json({
      success: true,
      message: 'Slideshow created successfully',
      downloadUrl: `/download/${path.basename(outputPath)}`,
      fileSize: fs.statSync(outputPath).size,
      imageCount: imagePaths.length
    });

    // Clean up input files after 5 minutes
    setTimeout(() => {
      const filesToClean = [...imagePaths, audioPath].filter(Boolean);
      cleanupFiles(filesToClean);
    }, 5 * 60 * 1000);

  } catch (error) {
    console.error('Slideshow creation error:', error);

    // Clean up files on error
    const filesToClean = [...imagePaths, audioPath, outputPath].filter(Boolean);
    cleanupFiles(filesToClean);

    res.status(500).json({
      error: 'Slideshow creation failed',
      message: error.message
    });
  }
});

// Create multiple unique slideshows
app.post('/create-multiple-slideshows', upload.fields([
  { name: 'images', maxCount: 100 },
  { name: 'audio', maxCount: 1 }
]), async (req, res) => {
  let imagePaths = [];
  let audioPath = null;

  try {
    const {
      count = 1,
      sendToTelegram: shouldSendToTelegram
    } = req.body;

    // Validate images
    if (!req.files?.images || req.files.images.length === 0) {
      return res.status(400).json({ error: 'No images provided. Please upload at least one image.' });
    }

    // Validate count
    const slideshowCount = parseInt(count);
    if (slideshowCount < 1 || slideshowCount > 100) {
      return res.status(400).json({ error: 'Count must be between 1 and 100' });
    }

    // Get image paths
    imagePaths = req.files.images.map(file => file.path);
    console.log(`Creating ${slideshowCount} unique slideshows with ${imagePaths.length} images`);

    // Get audio path if provided
    if (req.files?.audio) {
      audioPath = req.files.audio[0].path;
    }

    // Generate multiple slideshows
    const { results, errors } = await generateMultipleSlideshows(
      imagePaths,
      audioPath,
      slideshowCount,
      outputDir
    );

    // Send to Telegram if requested
    if (shouldSendToTelegram === 'true' && results.length > 0) {
      for (const result of results) {
        await sendToTelegram(result.path, `Slideshow ${result.index}/${slideshowCount}`);
      }
    }

    // Send response
    res.json({
      success: true,
      message: `Generated ${results.length} slideshows successfully`,
      results: results.map(r => ({
        index: r.index,
        downloadUrl: `/download/${r.filename}`,
        fileSize: r.size
      })),
      errors: errors.length > 0 ? errors : undefined,
      imageCount: imagePaths.length,
      totalGenerated: results.length,
      totalErrors: errors.length
    });

    // Clean up input files after 10 minutes
    setTimeout(() => {
      const filesToClean = [...imagePaths, audioPath].filter(Boolean);
      cleanupFiles(filesToClean);
    }, 10 * 60 * 1000);

  } catch (error) {
    console.error('Multiple slideshows creation error:', error);

    // Clean up files on error
    const filesToClean = [...imagePaths, audioPath].filter(Boolean);
    cleanupFiles(filesToClean);

    res.status(500).json({
      error: 'Multiple slideshows creation failed',
      message: error.message
    });
  }
});

// Download processed video
app.get('/download/:filename', (req, res) => {
  const filename = req.params.filename;
  const filePath = path.join(__dirname, 'output', filename);

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File not found' });
  }

  res.download(filePath, (err) => {
    if (err) {
      console.error('Download error:', err);
      res.status(500).json({ error: 'Download failed' });
    }
  });
});

// Error handling middleware
app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File too large' });
    }
  }
  
  console.error('Unhandled error:', error);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Video Processing Service running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`Telegram Bot: ${TELEGRAM_BOT_TOKEN ? 'Configured' : 'Not configured'}`);
  console.log(`API Token: ${process.env.API_TOKEN ? 'Configured' : 'Not configured'}`);
});

module.exports = app;
