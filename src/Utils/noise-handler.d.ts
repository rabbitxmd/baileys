/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
export function makeNoiseHandler({ keyPair: { private: privateKey, public: publicKey }, NOISE_HEADER, logger, routingInfo }: {
    keyPair: {
        private: any;
        public: any;
    };
    NOISE_HEADER: any;
    logger: any;
    routingInfo: any;
}): {
    encrypt: (plaintext: any) => any;
    decrypt: (ciphertext: any) => any;
    authenticate: (data: any) => void;
    mixIntoKey: (data: any) => void;
    finishInit: () => Promise<void>;
    processHandshake: ({ serverHello }: {
        serverHello: any;
    }, noiseKey: any) => any;
    encodeFrame: (data: any) => any;
    decodeFrame: (newData: any, onFrame: any) => Promise<void>;
};

/**
 * Verifies the server's Noise certificate chain: root-signed intermediate, intermediate-signed
 * leaf, and a leaf key equal to the server static key. Throws a Boom (400) on any failure.
 */
export function verifyNoiseCertificateChain(certChain: Uint8Array, serverStaticKey: Uint8Array, root?: {
    publicKey: Uint8Array;
    serial?: number;
}): void;
