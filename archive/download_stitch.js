const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

const screensData = JSON.parse(fs.readFileSync(path.join('C:', 'Users', 'anupa', '.gemini', 'antigravity', 'brain', '57ec9ff0-c26a-408c-8a29-8bd48452f586', '.system_generated', 'steps', '15', 'output.txt'), 'utf8'));
const designSystemsData = JSON.parse(fs.readFileSync(path.join('C:', 'Users', 'anupa', '.gemini', 'antigravity', 'brain', '57ec9ff0-c26a-408c-8a29-8bd48452f586', '.system_generated', 'steps', '23', 'output.txt'), 'utf8'));

const outputBaseDir = path.join(__dirname, 'stitch');
const screensDir = path.join(outputBaseDir, 'screens');
const designSystemDir = path.join(outputBaseDir, 'design_system');

if (!fs.existsSync(screensDir)) fs.mkdirSync(screensDir, { recursive: true });
if (!fs.existsSync(designSystemDir)) fs.mkdirSync(designSystemDir, { recursive: true });

function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    if (!url) {
      return resolve(null);
    }
    const file = fs.createWriteStream(destPath);
    const client = url.startsWith('https') ? https : http;

    const request = client.get(url, (response) => {
      // Handle redirects (e.g. 301, 302, 307)
      if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        file.close();
        if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
        return downloadFile(response.headers.location, destPath).then(resolve).catch(reject);
      }

      if (response.statusCode !== 200) {
        file.close();
        if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
        return reject(new Error(`Failed to download ${url}: HTTP ${response.statusCode}`));
      }

      response.pipe(file);
      file.on('finish', () => {
        file.close(() => resolve(destPath));
      });
    });

    request.on('error', (err) => {
      file.close();
      if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
      reject(err);
    });
  });
}

function sanitizeName(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

async function main() {
  console.log('Processing Design System...');
  if (designSystemsData.designSystems && designSystemsData.designSystems.length > 0) {
    const dsObj = designSystemsData.designSystems[0];
    const ds = dsObj.designSystem;
    
    // Save full JSON
    fs.writeFileSync(path.join(designSystemDir, 'design_system.json'), JSON.stringify(dsObj, null, 2), 'utf8');
    
    // Save design.md
    if (ds.designMd) {
      fs.writeFileSync(path.join(designSystemDir, 'design_system.md'), ds.designMd, 'utf8');
    }
    
    // Save guidelines
    if (ds.styleGuidelines) {
      fs.writeFileSync(path.join(designSystemDir, 'style_guidelines.md'), ds.styleGuidelines, 'utf8');
    }
    console.log('Design System saved successfully.');
  }

  console.log(`Processing ${screensData.screens.length} screens...`);
  const manifest = [];

  for (let i = 0; i < screensData.screens.length; i++) {
    const screen = screensData.screens[i];
    const screenId = screen.name.split('/').pop();
    const cleanTitle = sanitizeName(screen.title || 'untitled');
    console.log(`[${i + 1}/${screensData.screens.length}] Downloading Screen: ${screen.title} (${screenId})...`);

    const htmlFilename = `${screenId}_${cleanTitle}.html`;
    const imageFilename = `${screenId}_${cleanTitle}.png`;
    const htmlPath = path.join(screensDir, htmlFilename);
    const imagePath = path.join(screensDir, imageFilename);

    let htmlDownloaded = false;
    let imageDownloaded = false;

    if (screen.htmlCode && screen.htmlCode.downloadUrl) {
      try {
        await downloadFile(screen.htmlCode.downloadUrl, htmlPath);
        htmlDownloaded = true;
      } catch (err) {
        console.error(`Error downloading HTML for ${screen.title}:`, err.message);
      }
    }

    if (screen.screenshot && screen.screenshot.downloadUrl) {
      try {
        await downloadFile(screen.screenshot.downloadUrl, imagePath);
        imageDownloaded = true;
      } catch (err) {
        console.error(`Error downloading screenshot for ${screen.title}:`, err.message);
      }
    }

    manifest.push({
      id: screenId,
      title: screen.title,
      deviceType: screen.deviceType,
      width: screen.width,
      height: screen.height,
      htmlFile: htmlDownloaded ? htmlFilename : null,
      screenshotFile: imageDownloaded ? imageFilename : null,
      htmlUrl: screen.htmlCode ? screen.htmlCode.downloadUrl : null,
      screenshotUrl: screen.screenshot ? screen.screenshot.downloadUrl : null,
      rawResourceName: screen.name
    });
  }

  fs.writeFileSync(path.join(outputBaseDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log('All downloads completed successfully!');
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
