# 🎬 Video Processor

Сервис для обработки видео с заменой звука и добавлением водяных знаков. Идеально подходит для создания контента в социальных сетях.

## ✨ Возможности

- 📹 **Обработка видео** - загрузка файлов или по ссылкам (Instagram, TikTok, YouTube)
- 🎵 **Замена звука** - подмена аудиодорожки в видео
- 💧 **Водяные знаки** - добавление текста поверх видео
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
