FROM python:3.12-slim
WORKDIR /app
COPY app.py planner.py field.py operations.py ./
COPY web ./web
RUN mkdir /data && chown 10001 /data
USER 10001
ENV BIND=0.0.0.0 DB_FILE=/data/drill.db
EXPOSE 8080
CMD ["python","app.py"]
