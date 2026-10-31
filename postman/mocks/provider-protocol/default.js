// Explicit protocol stand-in derived from server/planner/service.py.
// It is not a model and none of its responses are real-model evidence.
const http = require('http');
http.createServer((req, res) => {
  let raw = '';
  req.on('data', chunk => { raw += chunk; });
  req.on('end', () => {
    if (req.method !== 'POST' || req.url !== '/chat/completions') {
      res.writeHead(501); return res.end();
    }
    const model = JSON.parse(raw).model.replace(/:free$/, '');
    const reply = () => {
      if (model === 'unavailable') { res.writeHead(429, {'Content-Type':'application/json'}); return res.end('{"error":{"message":"test rate limit"}}'); }
      if (model === 'error-envelope') { res.writeHead(200, {'Content-Type':'application/json'}); return res.end('{"error":{"code":429,"message":"test upstream failure"}}'); }
      res.writeHead(200, {'Content-Type':'application/json'});
      res.end(JSON.stringify({choices:[{message:{content:'not-json-test-output'}}]}));
    };
    if (model === 'slow') setTimeout(reply, 200); else reply();
  });
}).listen(process.env.PORT || 4500);
