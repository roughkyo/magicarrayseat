import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { fileURLToPath } from 'url'
import fs from 'fs'
import { Buffer } from 'buffer'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'save-image-api',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url === '/api/save-image' && req.method === 'POST') {
            const chunks = [];
            req.on('data', chunk => chunks.push(chunk));
            req.on('end', () => {
              try {
                const body = chunks.length > 0 ? Buffer.concat(chunks).toString() : '{"imageData":"","fileName":""}';
                const { imageData, fileName } = JSON.parse(body);

                console.log(`[Server] Saving image: ${fileName}`);

                const base64Data = imageData.replace(/^data:image\/png;base64,/, "");
                const saveDir = path.resolve(__dirname, 'save');

                if (!fs.existsSync(saveDir)) {
                  fs.mkdirSync(saveDir);
                }

                const filePath = path.join(saveDir, fileName);
                fs.writeFileSync(filePath, base64Data, 'base64');

                console.log(`[Server] Image saved at: ${filePath}`);

                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ status: 'success', path: filePath }));
              } catch (e) {
                console.error(`[Server] Save Error: ${e.message}`);
                res.statusCode = 500;
                res.end(JSON.stringify({ status: 'error', message: e.message }));
              }
            });
          } else {
            next();
          }
        });
      }
    }
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
