# Third-party code

`vendor/transformers/` contains unmodified files from the npm package **@huggingface/transformers 3.8.1** (`dist/transformers.min.js`, `dist/ort-wasm-simd-threaded.jsep.mjs`, `dist/ort-wasm-simd-threaded.jsep.wasm`), Apache License 2.0 (see `vendor/transformers/LICENSE`). Source: https://github.com/huggingface/transformers.js and https://www.npmjs.com/package/@huggingface/transformers/v/3.8.1

SHA-256:
- transformers.min.js `aa5002b70e789798da263f5f99c62bd3e8fcd0c119258a493c40c180648365fa`
- ort-wasm-simd-threaded.jsep.mjs `08fb86ec433c78bfb032c5d84a68b8e8e5a8d81268fa39e24314179a5767a5b9`
- ort-wasm-simd-threaded.jsep.wasm `c46655e8a94afc45338d4cb2b840475f88e5012d524509916e505079c00bfa39`

The Whisper speech model (Xenova/whisper-base.en, MIT) is downloaded at first use from huggingface.co and is not included in this repository.
