const fs = require('fs');
const path = require('path');
const dir = 'frontend/src/components/screens';

fs.readdirSync(dir).forEach(file => {
  if (file.endsWith('.tsx')) {
    const p = path.join(dir, file);
    let content = fs.readFileSync(p, 'utf8');
    
    // fix string onClicks
    content = content.replace(/onClick="[^"]*"/g, 'onClick={() => {}}');
    
    // fix checked/disabled/required="xxx" if any remaining
    content = content.replace(/checked="[^"]*"/g, 'checked={true}');
    content = content.replace(/disabled="[^"]*"/g, 'disabled={true}');
    
    fs.writeFileSync(p, content);
  }
});
