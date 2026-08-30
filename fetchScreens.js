const fs = require('fs');
const path = require('path');
const https = require('https');

const screensJsonPath = 'C:/Users/LENOVO/.gemini/antigravity-ide/brain/ee0b26f0-d08d-4330-bf33-ee21fc514991/.system_generated/steps/290/output.txt';
const outDir = path.join(__dirname, 'frontend/src/components/screens');

if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

const data = JSON.parse(fs.readFileSync(screensJsonPath, 'utf8'));

const download = (url, dest) => {
  return new Promise((resolve, reject) => {
    https.get(url, (response) => {
      let html = '';
      response.on('data', (chunk) => { html += chunk; });
      response.on('end', () => {
        // Simple HTML to JSX conversion
        let jsx = html
          .replace(/class=/g, 'className=')
          .replace(/for=/g, 'htmlFor=')
          .replace(/<!--[\s\S]*?-->/g, '') // remove comments
          .replace(/<img([^>]*)>/g, '<img$1 />')
          .replace(/<input([^>]*)>/g, '<input$1 />')
          .replace(/<br([^>]*)>/g, '<br$1 />')
          .replace(/<hr([^>]*)>/g, '<hr$1 />')
          .replace(/<meta([^>]*)>/g, '<meta$1 />')
          .replace(/<link([^>]*)>/g, '<link$1 />')
          .replace(/style="([^"]*)"/g, (match, styleString) => {
            // Very naive style conversion
            const styleObj = {};
            styleString.split(';').forEach(rule => {
              if (rule.trim() === '') return;
              const [key, value] = rule.split(':');
              if (key && value) {
                const camelKey = key.trim().replace(/-([a-z])/g, g => g[1].toUpperCase());
                styleObj[camelKey] = value.trim();
              }
            });
            return `style={${JSON.stringify(styleObj)}}`;
          });
          
        const componentName = dest.split(/[\\/]/).pop().replace('.tsx', '').replace(/[^a-zA-Z0-9]/g, '');
        const finalJsx = `import React from 'react';\nimport './${componentName}.css';\n\nexport default function ${componentName}() {\n  return (\n    <>\n${jsx}\n    </>\n  );\n}`;
        fs.writeFileSync(dest, finalJsx);
        resolve();
      });
    }).on('error', reject);
  });
};

const sanitizeName = (title) => {
  return title
    .replace(/ - UrbanPulse/g, '')
    .replace(/[^a-zA-Z0-9 ]/g, '')
    .split(' ')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
};

async function main() {
  for (const screen of data.screens) {
    if (screen.htmlCode && screen.htmlCode.downloadUrl) {
      const name = sanitizeName(screen.title);
      const dest = path.join(outDir, `${name}.tsx`);
      const cssDest = path.join(outDir, `${name}.css`);
      
      console.log(`Downloading ${name}...`);
      await download(screen.htmlCode.downloadUrl, dest);
      
      // Create empty css file for now, since styles are usually inline or in <style> blocks in Stitch exports
      // If we need to extract <style> later we can.
      fs.writeFileSync(cssDest, '/* Styles for ' + name + ' */');
    }
  }
  console.log('All screens downloaded and converted.');
}

main().catch(console.error);
