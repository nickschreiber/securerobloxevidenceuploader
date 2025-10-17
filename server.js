const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const fetch = require('node-fetch');
const FormData = require('form-data');

const app = express();
const upload = multer({ dest: 'uploads/' });

// Replace with your actual Discord webhook URL
const DISCORD_WEBHOOK_URL = 'DISCORD/WEBHOOK/URL/HERE';

app.use(express.static('.'));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Function to fetch Roblox numeric ID by exact username
const fetchRobloxId = async (username) => {
  try {
    const resp = await fetch(`https://api.roblox.com/users/get-by-username?username=${encodeURIComponent(username)}`);
    const data = await resp.json();
    if (data && data.Id) return data.Id;
    return null;
  } catch (err) {
    console.error('Roblox API error:', err);
    return null;
  }
};

app.post('/upload', upload.single('video'), async (req, res) => {
  const username = req.body.username;
  const discordID = req.body.discordID;

  if (!username || !discordID) {
    return res.status(400).json({ success: false, error: 'Username and Discord ID required.' });
  }

  console.log('Received username:', username);
  console.log('Received discordID:', discordID);

  try {
    const filePath = path.join(__dirname, req.file.path);
    const fileBuffer = fs.readFileSync(filePath);

    // SHA-256 hash
    const hashSum = crypto.createHash('sha256');
    hashSum.update(fileBuffer);
    const hex = hashSum.digest('hex');

    // Rename file
    const newFileName = `${hex}.webm`;
    const newFilePath = path.join('uploads', newFileName);
    fs.renameSync(filePath, newFilePath);

    console.log(`✅ File saved locally: ${newFileName}`);

    // Get Roblox profile link
    const userId = await fetchRobloxId(username);
    const robloxProfile = userId
      ? `https://www.roblox.com/users/${userId}/profile`
      : `https://www.roblox.com/users/search?keyword=${encodeURIComponent(username)}`;

    // Current date and time
    const now = new Date();
    const dateTimeStr = now.toLocaleString();

    let discordStatus = 'skipped';
    const stats = fs.statSync(newFilePath);

    try {
      if (stats.size <= 8 * 1024 * 1024) {
        // Send file to Discord
        const formData = new FormData();
        formData.append('file', fs.createReadStream(newFilePath));
        formData.append('payload_json', JSON.stringify({
          content: `New recording!\nRoblox Username: ${username}\nRoblox Profile Link: ${robloxProfile}\nDiscord ID: ${discordID}\nDate & Time: ${dateTimeStr}`
        }));

        const response = await fetch(DISCORD_WEBHOOK_URL, {
          method: 'POST',
          body: formData,
          headers: formData.getHeaders()
        });

        console.log('Discord response status:', response.status, response.statusText);
        discordStatus = response.ok ? 'sent' : `failed (${response.status})`;
      } else {
        // File too large for Discord
        await fetch(DISCORD_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: `⚠️ File \`${newFileName}\` was too large for Discord and was not uploaded.\nRoblox Username: ${username}\nRoblox Profile Link: ${robloxProfile}\nDiscord ID: ${discordID}\nDate & Time: ${dateTimeStr}`
          })
        });
        discordStatus = 'too_large';
      }
    } catch (err) {
      console.error('Discord fetch error:', err);
      discordStatus = 'error';
    }

    res.json({ success: true, hash: hex, discord: discordStatus });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

app.listen(3000, () => console.log('Server running → http://localhost:3000'));
