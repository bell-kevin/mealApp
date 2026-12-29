# The reader's models

`find-lines.onnx` marks where the lines of text are in a photo. `read-line.onnx` reads one line. `characters.json` says which character each of its answers stands for.

They are the detection and recognition models of [PP-OCRv6 small](https://github.com/PaddlePaddle/PaddleOCR), copyright PaddlePaddle Authors, under the [Apache License 2.0](LICENSE.txt). They were changed for this site by `prune.py`, without any retraining:

- The line reader knew 18,708 characters. Only the 349 that Western languages and recipes use were kept.
- The weights are stored as 16-bit numbers. Together the two models went from 31 MB to 11 MB, and read the test cards exactly as well as before.

To make them again, take the ONNX version of both models from the npm package `@img-text-selection/model-ppocrv6-small`, then run `python3 prune.py <folder with det.onnx, rec.onnx and dictionary.json> <output folder>` (it needs `numpy` and `onnx`), and rename `det.onnx` to `find-lines.onnx`, `rec.onnx` to `read-line.onnx` and `dictionary.json` to `characters.json`.
