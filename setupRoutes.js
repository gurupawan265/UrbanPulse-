const fs = require('fs');
const path = require('path');

const appDir = path.join(__dirname, 'frontend/src/app');

const routes = {
  '(auth)/login': 'LogInSignUp',
  '(auth)/signup': 'LogInSignUp',
  '(marketing)': 'UrbanPulseHomePage',
  'search': 'SearchResults',
  'listings/[id]': 'ListingDetailSonyAlphaA7IV',
  'listings/create': 'CreateAListingBasics',
  'bookings/[id]/checkout': 'Checkout',
  'bookings/[id]': 'BookingStatus',
  'dashboard/owner': 'OwnerDashboardOverview',
  'dashboard/renter': 'MyBookings',
  'messages': 'Messages',
};

for (const [routePath, component] of Object.entries(routes)) {
  const fullPath = path.join(appDir, routePath);
  if (!fs.existsSync(fullPath)) {
    fs.mkdirSync(fullPath, { recursive: true });
  }
  
  const pageJsx = `import ${component} from '@/components/screens/${component}';\n\nexport default function Page() {\n  return <${component} />;\n}\n`;
  fs.writeFileSync(path.join(fullPath, 'page.tsx'), pageJsx);
  console.log(`Created page.tsx for ${routePath}`);
}
