# 🎬 Video & Slideshow Processor

Мощный сервис для обработки видео и создания слайд-шоу с анимированными эффектами. Идеально подходит для создания контента в социальных сетях.

## ✨ Возможности

### Обработка видео
- 📹 **Обработка видео** - загрузка файлов или по ссылкам (Instagram, TikTok, YouTube)
- 🎵 **Замена звука** - подмена аудиодорожки в видео
- 💧 **Водяные знаки** - добавление текста поверх видео

### Создание слайд-шоу
- 🖼️ **Слайд-шоу из фото** - создание видео из изображений с анимацией
- ✨ **Эффекты анимации** - зум (zoom in/out), параллакс, панорама, Ken Burns эффект
- 🎬 **Переходы** - плавные переходы между слайдами (fade, wipe, slide, dissolve)
- 🔄 **Уникальные видео** - генерация множества видео с разным порядком изображений
- 🎵 **Аудио треки** - наложение музыки на слайд-шоу

### Интеграция
- 📱 **Telegram интеграция** - автоматическая отправка результата
- 🔗 **Webhook API** - автоматизация обработки
- 🌐 **Веб-интерфейс** - удобный UI для ручной обработки

## 🚀 Быстрый старт

### Развертывание в Google Cloud Run

1. **Клонируйте репозиторий:**
   ```bash
   git clone https://github.com/pashaki84/video-processor.git
   cd video-processor
   ```

2. **Создайте проект в Google Cloud:**
   ```bash
   gcloud projects create your-project-id
   gcloud config set project your-project-id
   ```

3. **Включите необходимые API:**
   ```bash
   gcloud services enable cloudbuild.googleapis.com
   gcloud services enable run.googleapis.com
   ```

4. **Соберите и разверните:**
   ```bash
   gcloud builds submit --tag gcr.io/your-project-id/video-processor
   gcloud run deploy video-processor \
     --image gcr.io/your-project-id/video-processor \
     --platform managed \
     --region us-central1 \
     --allow-unauthenticated \
     --memory=2Gi \
     --cpu=2 \
     --timeout=3600
   ```

### Локальная разработка

1. **Установите зависимости:**
   ```bash
   npm install
   ```

2. **Установите системные зависимости:**
   ```bash
   # Ubuntu/Debian
   sudo apt-get install ffmpeg python3 python3-pip
   pip3 install yt-dlp
   
   # macOS
   brew install ffmpeg python3
   pip3 install yt-dlp
   ```

3. **Запустите сервер:**
   ```bash
   npm start
   # или для разработки
   npm run dev
   ```

4. **Откройте в браузере:**
   ```
   http://localhost:8080
   ```

## ⚙️ Настройка

### Переменные окружения

Создайте файл `.env` или установите переменные:

```bash
# Telegram бот (опционально)
TELEGRAM_BOT_TOKEN=your_bot_token
TELEGRAM_CHAT_ID=your_chat_id

# Порт сервера
PORT=8080

# Окружение
NODE_ENV=production
```

### Получение Telegram токена

1. Найдите [@BotFather](https://t.me/BotFather) в Telegram
2. Отправьте `/newbot` и следуйте инструкциям
3. Скопируйте токен и установите в `TELEGRAM_BOT_TOKEN`
4. Найдите ID чата через [@userinfobot](https://t.me/userinfobot)

## 📡 API Документация

### POST /process-video

Обработка видео с загрузкой файлов:

```bash
curl -X POST http://your-service-url/process-video \
  -F "video=@video.mp4" \
  -F "audio=@audio.mp3" \
  -F "watermarkText=@your_channel" \
  -F "sendToTelegram=true"
```

Обработка видео по ссылке:

```bash
curl -X POST http://your-service-url/process-video \
  -F "videoUrl=https://instagram.com/reel/..." \
  -F "watermarkText=@your_channel"
```

### POST /create-slideshow

Создание слайд-шоу из изображений:

```bash
curl -X POST http://your-service-url/create-slideshow \
  -F "images=@photo1.jpg" \
  -F "images=@photo2.jpg" \
  -F "images=@photo3.jpg" \
  -F "audio=@music.mp3" \
  -F "imageDuration=3" \
  -F "transition=fade" \
  -F "transitionDuration=0.5" \
  -F "randomEffects=true" \
  -F "sendToTelegram=true"
```

**Параметры:**
- `images` - изображения (можно до 100)
- `audio` - аудио файл (опционально)
- `imageDuration` - длительность каждого изображения в секундах (по умолчанию 3)
- `transition` - тип перехода: fade, wipeleft, wiperight, slideleft, slideright, dissolve
- `transitionDuration` - длительность перехода в секундах (по умолчанию 0.5)
- `randomEffects` - случайные эффекты анимации (true/false)
- `sendToTelegram` - отправить в Telegram (true/false)

**Доступные эффекты анимации:**
- Zoom In - приближение изображения
- Zoom Out - отдаление изображения
- Pan Right - движение вправо
- Pan Left - движение влево
- Pan Up - движение вверх
- Pan Down - движение вниз
- Pan Diagonal - диагональное движение
- Ken Burns - комбинированный эффект зума и панорамы

### POST /create-multiple-slideshows

Создание множества уникальных слайд-шоу с разным порядком изображений:

```bash
curl -X POST http://your-service-url/create-multiple-slideshows \
  -F "images=@photo1.jpg" \
  -F "images=@photo2.jpg" \
  -F "images=@photo3.jpg" \
  -F "audio=@music.mp3" \
  -F "count=10" \
  -F "sendToTelegram=true"
```

**Параметры:**
- `images` - изображения (можно до 100)
- `audio` - аудио файл (опционально)
- `count` - количество уникальных видео (1-100)
- `sendToTelegram` - отправить в Telegram (true/false)

**Пример ответа:**
```json
{
  "success": true,
  "message": "Generated 10 slideshows successfully",
  "results": [
    {
      "index": 1,
      "downloadUrl": "/download/slideshow-123456789-1.mp4",
      "fileSize": 5242880
    }
  ],
  "imageCount": 20,
  "totalGenerated": 10,
  "totalErrors": 0
}
```

### POST /webhook

Webhook для автоматической обработки:

```bash
curl -X POST http://your-service-url/webhook \
  -H "Content-Type: application/json" \
  -d '{
    "videoUrl": "https://instagram.com/reel/...",
    "audioUrl": "https://example.com/audio.mp3",
    "watermarkText": "@your_channel",
    "callbackUrl": "https://your-site.com/callback"
  }'
```

### GET /download/:filename

Скачивание обработанного видео:

```bash
curl -O http://your-service-url/download/processed-123456789.mp4
```

## 💡 Примеры использования

### Создание слайд-шоу для Instagram Reels

```bash
# 1. Подготовьте 10-15 изображений и музыкальный трек
# 2. Создайте слайд-шоу
curl -X POST http://localhost:8080/create-slideshow \
  -F "images=@photo1.jpg" \
  -F "images=@photo2.jpg" \
  -F "images=@photo3.jpg" \
  -F "audio=@music.mp3" \
  -F "imageDuration=2" \
  -F "transition=fade" \
  -F "randomEffects=true"

# Получите видео в формате 1920x1080 с анимированными эффектами
```

### Генерация 100 уникальных видео для рекламы

```bash
# Из 100 изображений создать 100 разных видео
curl -X POST http://localhost:8080/create-multiple-slideshows \
  -F "images=@img1.jpg" \
  -F "images=@img2.jpg" \
  ... (100 изображений) \
  -F "audio=@background_music.mp3" \
  -F "count=100"

# Каждое видео будет иметь уникальный порядок изображений
# и разные эффекты анимации
```

### Автоматизация через Webhook

```javascript
// Интеграция с вашим сервисом
const createSlideshow = async (images, audioUrl) => {
  const response = await fetch('http://your-service/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageUrls: images,
      audioUrl: audioUrl,
      options: {
        imageDuration: 3,
        randomEffects: true
      }
    })
  });
  return response.json();
};
```

## 🎨 Эффекты анимации

Приложение поддерживает следующие эффекты:

1. **Zoom In** - медленное приближение к изображению
2. **Zoom Out** - медленное отдаление от изображения
3. **Pan Right** - панорама слева направо
4. **Pan Left** - панорама справа налево
5. **Pan Up** - панорама снизу вверх
6. **Pan Down** - панорама сверху вниз
7. **Pan Diagonal** - диагональная панорама
8. **Ken Burns** - комбинированный эффект зума и панорамы

Все эффекты применяются случайным образом к каждому изображению, создавая динамичное и профессионально выглядящее видео.

## 🔧 Конфигурация

### Настройки FFmpeg

В коде можно изменить параметры обработки видео:

```javascript
// Качество видео (CRF: 0-51, меньше = лучше качество)
'-crf 23'

// Скорость кодирования
'-preset fast'  // ultrafast, superfast, veryfast, faster, fast, medium, slow, slower, veryslow

// Размер водяного знака
fontsize=24

// Позиция водяного знака
x=10:y=10  // левый верхний угол
```

### Ограничения файлов

```javascript
// Максимальный размер файла (в байтах)
limits: { fileSize: 100 * 1024 * 1024 } // 100MB

// Поддерживаемые форматы
accept="video/*,audio/*"
```

## 📦 Структура проекта

```
video-processor/
├── app.js              # Основной сервер
├── package.json        # Зависимости Node.js
├── Dockerfile          # Конфигурация Docker
├── .gitignore         # Исключения Git
├── README.md          # Документация
└── public/
    └── index.html     # Веб-интерфейс
```

## 🐛 Решение проблем

### Ошибки FFmpeg

```bash
# Проверьте установку FFmpeg
ffmpeg -version

# Проверьте права доступа
chmod 755 /usr/local/bin/ffmpeg
```

### Ошибки yt-dlp

```bash
# Обновите yt-dlp
pip3 install --upgrade yt-dlp

# Проверьте версию
yt-dlp --version
```

### Проблемы с памятью

Увеличьте лимиты в Cloud Run:

```bash
gcloud run services update video-processor \
  --memory=4Gi \
  --cpu=4
```

### Timeout ошибки

Увеличьте время ожидания:

```bash
gcloud run services update video-processor \
  --timeout=3600
```

## 📊 Мониторинг

### Логи Cloud Run

```bash
gcloud logs read --service=video-processor --limit=50
```

### Health Check

```bash
curl http://your-service-url/
```

Ответ должен быть:
```json
{
  "status": "OK",
  "message": "Video Processing Service is running"
}
```

## 🔒 Безопасность

- Сервис не сохраняет загруженные файлы после обработки
- Автоматическая очистка временных файлов
- Валидация типов файлов
- Ограничения размера загрузки

## 📄 Лицензия

MIT License - см. файл LICENSE

## 🤝 Вклад в проект

1. Fork репозиторий
2. Создайте feature branch (`git checkout -b feature/amazing-feature`)
3. Commit изменения (`git commit -m 'Add amazing feature'`)
4. Push в branch (`git push origin feature/amazing-feature`)
5. Откройте Pull Request

## 📞 Поддержка

- GitHub Issues: [Создать issue](https://github.com/pashaki84/video-processor/issues)
- Email: support@example.com

---

**Создано с ❤️ для обработки видео контента**
