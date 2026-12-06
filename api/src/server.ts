import './load-env';

import app from './app';

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';

app.listen(PORT as number, HOST, () => {
  console.log(`🚀 StandVault API running at http://${HOST}:${PORT}`);
});
