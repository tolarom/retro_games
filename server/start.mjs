import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import sirv from 'sirv'
import { roomApi } from './rooms.ts'
const serve = sirv(fileURLToPath(new URL('../dist/', import.meta.url)))
const port = Number(process.env.PORT || 4173)
createServer((req, res) => roomApi(req, res, () => serve(req, res))).listen(port, '0.0.0.0', () =>
  console.log('Pocket Arcade listening on port ' + port),
)
