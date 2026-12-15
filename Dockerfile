FROM node:22-alpine AS web
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY index.html main.tsx style.css tsconfig.json ./
RUN npm run build
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY *.py analytics.sql ./
COPY migrations migrations
COPY --from=web /app/dist dist
CMD ["uvicorn","main:app","--host","0.0.0.0","--port","8000"]
