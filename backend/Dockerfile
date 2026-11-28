FROM node:22-alpine
WORKDIR /app
COPY backend/package*.json ./backend/
RUN cd backend && npm ci --omit=dev && npm cache clean --force
COPY backend ./backend
COPY shared ./shared
RUN mkdir -p /app/backend/uploads /app/backend/.mailbox /app/private && chown -R node:node /app
USER node
WORKDIR /app/backend
ENV NODE_ENV=production PORT=5000
EXPOSE 5000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s CMD node -e "fetch('http://127.0.0.1:5000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
