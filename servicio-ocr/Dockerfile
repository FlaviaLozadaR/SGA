FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 && rm -rf /var/lib/apt/lists/*
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
COPY plantillas ./plantillas
COPY descargar_modelo.py .
RUN python descargar_modelo.py
ENV OCR_HOST=0.0.0.0
CMD ["python", "-m", "app"]
