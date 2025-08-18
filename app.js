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
    if (file.mimetype.startsWith('video/') || file.mimetype.startsWith('audio/')) {
      cb(null, true);
    } else {
      cb(new Error('Only video and audio files are allowed!'));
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

// Routes

// Health check
app.get('/', (req, res) => {
  res.json({
    status: 'OK',
    message: 'Video Processing Service is running',
    endpoints: {
      '/process-video': 'POST - Process video with audio replacement and watermark',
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
