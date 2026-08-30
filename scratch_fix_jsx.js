const fs = require('fs');
const path = require('path');
const dir = 'frontend/src/components/screens';

fs.readdirSync(dir).forEach(file => {
  if (file.endsWith('.tsx') && file !== 'MyBookings.tsx' && file !== 'OwnerDashboardOverview.tsx') {
    const p = path.join(dir, file);
    let content = fs.readFileSync(p, 'utf8');
    content = content.replace(/<!DOCTYPE html>[\s\S]*?<body[^>]*>/gi, '<div className="bg-surface text-on-surface font-body-md min-h-screen">');
    content = content.replace(/<\/body>\s*<\/html>/gi, '</div>');
    fs.writeFileSync(p, content);
  }
});
