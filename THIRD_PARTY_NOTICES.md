# Third-party code

`vendor/transformers/` contains unmodified files from the npm package **@huggingface/transformers 3.8.1** (`dist/transformers.min.js`, `dist/ort-wasm-simd-threaded.jsep.mjs`, `dist/ort-wasm-simd-threaded.jsep.wasm`), Apache License 2.0 (see `vendor/transformers/LICENSE`). Source: https://github.com/huggingface/transformers.js and https://www.npmjs.com/package/@huggingface/transformers/v/3.8.1

SHA-256:
- transformers.min.js `aa5002b70e789798da263f5f99c62bd3e8fcd0c119258a493c40c180648365fa`
- ort-wasm-simd-threaded.jsep.mjs `08fb86ec433c78bfb032c5d84a68b8e8e5a8d81268fa39e24314179a5767a5b9`
- ort-wasm-simd-threaded.jsep.wasm `c46655e8a94afc45338d4cb2b840475f88e5012d524509916e505079c00bfa39`

`vendor/tesseract/` contains unmodified files, Apache License 2.0 (see `vendor/tesseract/LICENSE` and `LICENSE-core`):
- `tesseract.esm.min.js`, `worker.min.js` from npm **tesseract.js 7.0.0** (`dist/`). SHA-256 `64871d76c75609fd5413b88a8171e2ef40deedd77d5875ba23df104b2d05eb29`, `576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d`. Source: https://github.com/naptha/tesseract.js
- `tesseract-core-simd-lstm.wasm.js` from npm **tesseract.js-core** (identical to version 6.1.2). SHA-256 `9d7c43fb206dc9f48475228b46bf35f888fa9e6259da2e67d5a75c77049f2dc7`. Source: https://github.com/naptha/tesseract.js-core
- `eng.traineddata.gz` from npm **@tesseract.js-data/eng 1.0.0** (`4.0.0_best_int/`). SHA-256 `45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91`. Trained data from https://github.com/tesseract-ocr/tessdata_best (Apache 2.0).

The Whisper speech model (Xenova/whisper-base.en, MIT) is downloaded at first use from huggingface.co and is not included in this repository.
