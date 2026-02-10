/**
 * DeepSeek Web Background AI Server
 * WITH FIFO QUEUE - Process requests one at a time in order
 */

const express = require('express');
const bodyParser = require('body-parser');
const { chromium } = require('playwright');

const app = express();
app.use(bodyParser.json());

const PORT = 3000;
const URL = 'https://chat.deepseek.com';
const SESSION = 'deepseek-session.json';

// ===== FIFO QUEUE SYSTEM =====
const requestQueue = [];
let isProcessing = false;

async function processQueue() {
  if (isProcessing || requestQueue.length === 0) return;
  
  isProcessing = true;
  const { sender, message, res } = requestQueue.shift();
  
  console.log(`📨 Processing: ${sender} - "${message.substring(0, 30)}..."`);
  console.log(`📋 Queue remaining: ${requestQueue.length}`);

  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      args: ['--disable-gpu', '--no-sandbox']
    });

    const context = await browser.newContext({ storageState: SESSION });
    const page = await context.newPage();

    await page.goto(URL, { waitUntil: 'networkidle' });

    const input = 'textarea[placeholder="Message DeepSeek"]';
    await page.waitForSelector(input);
    
    // Prompt injection - Gen Z personality
    const systemPrompt = 'Kamu adalah Gen Z yang kalem dan santai.';
    const senderName = sender || 'Someone';
    const fullMessage = `${systemPrompt}\n\n${senderName}:\n${message}`;
    
    await page.fill(input, fullMessage);
    await page.keyboard.press('Enter');

    // ===== WAIT UNTIL RESPONSE DOM IDLE =====
    const reply = await page.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));

      let lastHTML = '';
      let lastCodeBlocks = 0;
      let idleTime = 0;

      const MAX_WAIT = 120000; // guard 2 menit
      const CHECK_INTERVAL = 500;
      const REQUIRED_IDLE = 3000; // HARUS idle 3 detik

      const start = Date.now();

      while (Date.now() - start < MAX_WAIT) {
        const messages = document.querySelectorAll('div.ds-message');
        if (!messages.length) {
          await sleep(CHECK_INTERVAL);
          continue;
        }

        const last = messages[messages.length - 1];
        const markdown = last.querySelector('div.ds-markdown');
        if (!markdown) {
          await sleep(CHECK_INTERVAL);
          continue;
        }

        const html = markdown.innerHTML;
        const codeBlocks = markdown.querySelectorAll('pre code').length;

        if (html === lastHTML && codeBlocks === lastCodeBlocks) {
          idleTime += CHECK_INTERVAL;
          if (idleTime >= REQUIRED_IDLE && html.length > 100) {
            return markdown.innerText.trim();
          }
        } else {
          idleTime = 0;
          lastHTML = html;
          lastCodeBlocks = codeBlocks;
        }

        await sleep(CHECK_INTERVAL);
      }

      // fallback kalau AI terlalu lama / error
      return lastHTML
        ? document.querySelector('div.ds-message:last-child div.ds-markdown')?.innerText.trim() || ''
        : '';
    });

    await browser.close();
    console.log(`✅ Done: ${sender} - reply length: ${reply.length}`);
    res.json({ reply });

  } catch (err) {
    if (browser) await browser.close();
    console.error(`❌ Error for ${sender}:`, err);
    res.status(500).json({ error: err.toString() });
  }

  isProcessing = false;
  
  // Process next in queue
  processQueue();
}

// ===== ENDPOINT =====
app.post('/chat', async (req, res) => {
  const { sender, message } = req.body;
  if (!message) return res.status(400).json({ error: 'message required' });

  console.log(`📥 Queued: ${sender || 'Someone'} - "${message.substring(0, 30)}..."`);
  
  // Add to queue
  requestQueue.push({ sender, message, res });
  
  // Try to process
  processQueue();
});

app.listen(PORT, () => {
  console.log(`🔥 DeepSeek AI Server READY → http://localhost:${PORT}/chat`);
  console.log(`📋 FIFO Queue enabled - requests processed in order`);
});
