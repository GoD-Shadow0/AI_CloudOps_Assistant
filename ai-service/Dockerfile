FROM python:3.13-slim
WORKDIR /app
COPY requirements*.txt ./
RUN pip install --no-cache-dir -r requirements-semantic.txt
COPY app app
COPY models models
RUN useradd --create-home cloudops && mkdir data && chown cloudops:cloudops data
USER cloudops
ENV PORT=8000
EXPOSE 8000
CMD ["sh","-c","exec python -m uvicorn app.main:app --host 0.0.0.0 --port \"$PORT\""]
