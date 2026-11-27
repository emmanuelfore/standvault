import dotenv from 'dotenv';
dotenv.config();

import app from './app';

const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0';

app.listen(PORT as number, HOST, () => {
  console.log(`🚀 StandVault API running at http://${HOST}:${PORT}`);
  console.log(`📡 Local Network: http://172.20.10.6:${PORT}`);
});
