import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import makeWASocket, { Browsers, DisconnectReason, useMultiFileAuthState } from '../src/index.js'

const args = process.argv.slice(2)
const checkOnly = args.includes('--check-only')
const phone = (args.find(a => !a.startsWith('--')) || process.env.PAIRING_PHONE || '').replace(/\D/g, '')

if (!phone) {
    console.error('Usage: node script/testpairing.js <number> [--check-only]')
    console.error('Example: node script/testpairing.js 919812345678')
    console.error('The number can also be given with the PAIRING_PHONE env variable.')
    console.error('')
    console.error('--check-only  only reports whether the server accepted or rejected the request; the code is never printed.')
    console.error('              Always use it where other people can read the logs.')
    process.exit(2)
}

/**
 * A throwaway session directory so a live bot's credentials are never touched.
 * Pairing writes creds as it goes, and reusing the bot's folder would replace
 * the identity it is already connected with.
 */
const sessionDir = join(tmpdir(), 'rabbitxmd-pairing-test-' + Date.now())

const log = (...parts) => console.log(new Date().toISOString().slice(11, 19), ...parts)

const cleanup = async () => rm(sessionDir, { recursive: true, force: true }).catch(() => {})
process.on('uncaughtException', async error => { console.error(error); await cleanup(); process.exit(1) })
process.on('unhandledRejection', async error => { console.error(error); await cleanup(); process.exit(1) })

const silent = { level: 'silent', trace() {}, debug() {}, info() {}, warn() {}, error() {}, fatal() {} }
silent.child = () => silent

const { state, saveCreds } = await useMultiFileAuthState(sessionDir)

const sock = makeWASocket({
    auth: state,
    browser: Browsers.macOS('Chrome'),
    printQRInTerminal: false,
    logger: silent
})

sock.ev.on('creds.update', saveCreds)

let finished = false
const finish = async (code) => {
    if (finished) return
    finished = true
    try { sock.end(undefined) } catch {}
    await cleanup()
    process.exit(code)
}

sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update
    if (qr) log('server sent a QR (normal, ignore it)')

    if (connection === 'open') {
        log('PAIRING SUCCEEDED — device linked')
        await finish(0)
    }

    if (connection === 'close') {
        const reason = lastDisconnect?.error?.output?.statusCode
        if (reason === DisconnectReason.restartRequired) {
            log('server asked for a restart (normal after a successful pairing)')
            await finish(0)
            return
        }
        log('connection closed, reason:', reason ?? lastDisconnect?.error?.message ?? '-')
        await finish(1)
    }
})

const sleep = ms => new Promise(r => setTimeout(r, ms))
await sleep(3000)

log('requesting a pairing code for', phone)

try {
    const code = await sock.requestPairingCode(phone)
    console.log('')
    if (checkOnly) {
        log('registration ACCEPTED by the server — ref recorded')
        log('The code is not printed because --check-only is on.')
        log('The server accepted the request, so there is no rate limit or feature block.')
        await finish(0)
    }
    console.log('  PAIRING CODE : ' + code.match(/.{1,4}/g).join('-'))
    console.log('')
    log('registration ACCEPTED by the server — ref recorded')
    log('Check your phone now: a "new device is trying to connect" notification should appear.')
    log('If there is no notification, open WhatsApp > Linked Devices > Link with phone number,')
    log('then type the code above. If the code is accepted, the registration worked')
    log('and only the push notification is not arriving.')
    console.log('')
    log('waiting up to 3 minutes...')
}
catch (error) {
    console.log('')
    log('REGISTRATION REJECTED')
    log('message:', error.message)
    log('code   :', error.output?.statusCode ?? error.data ?? '-')
    console.log('')
    if (String(error.message).includes('rate-overlimit')) {
        log('Meaning: too many attempts. Wait a few hours before trying again.')
    }
    else if (/not-allowed|not-acceptable|feature/i.test(String(error.message))) {
        log('Meaning: link-with-phone-number is not enabled for this account.')
    }
    else if (String(error.message).includes('international format')) {
        log('Meaning: wrong number format. Use the country code without a leading 0, e.g. 919812345678.')
    }
    else {
        log('This is the raw reply from the server.')
    }
    await finish(1)
}

await sleep(180000)
if (!finished) {
    log('timed out, the code was not used')
    await finish(1)
}
