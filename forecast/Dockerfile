# Ciclo forecast service: IBM Granite TTM on CPU. Build from the repo root or from forecast/ (context = forecast/).
FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 HF_HOME=/app/hf FORECAST_HOST=0.0.0.0 PORT=8790
WORKDIR /app

# CPU-only PyTorch first (the default Linux wheel bundles CUDA and is several GB), then granite-tsfm.
COPY requirements.txt .
RUN pip install --index-url https://download.pytorch.org/whl/cpu torch \
 && pip install -r requirements.txt

COPY service.py .
# Download both TTM variants at build time so the first request doesn't wait for Hugging Face.
RUN python -c "import service; [service.model_for(c, h) for c, h in service.VARIANTS]"

EXPOSE 8790
CMD ["python", "service.py"]
