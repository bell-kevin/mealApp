"""Makes the reader's two models small enough for a phone, without retraining.

1. The line reader knows 18,708 characters. A recipe in English needs a few
   hundred, so the last layer keeps only those rows.
2. Weights are stored as 16-bit numbers and turned back into 32-bit ones by a
   Cast at the start, so the maths is the same as before.
"""
import json, sys, numpy as np, onnx
from onnx import helper as oh, numpy_helper as nh, TensorProto as T
src, out = sys.argv[1], sys.argv[2]
chars = json.load(open(f'{src}/dictionary.json'))
want = lambda c: len(c) == 1 and (0x20 < ord(c) < 0x180 or c in '‐‑–—‘’“”„•…′″⁄™℃℉№⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞×÷≈≤≥−∞√△▲▼◆◇○●★☆✓✔→←↑↓ﬁﬂ')
keep = [i for i, c in enumerate(chars) if want(c)]
def half(m):
    g = m.graph; new = []; casts = []
    for i in g.initializer:
        a = nh.to_array(i)
        if a.dtype == np.float32 and a.size > 64:
            assert np.abs(a).max() < 65000
            new.append(nh.from_array(a.astype(np.float16), i.name + '_h'))
            casts.append(oh.make_node('Cast', [i.name + '_h'], [i.name], to=T.FLOAT))
        else: new.append(i)
    del g.initializer[:]; g.initializer.extend(new)
    nodes = list(g.node); del g.node[:]; g.node.extend(casts + nodes)
    return m
rec = onnx.load(f'{src}/rec.onnx')
idx = [0] + [i + 1 for i in keep] + [len(chars) + 1]  # blank, the kept ones, space
for i in rec.graph.initializer:
    if i.name in ('linear_8.w_0', 'linear_8.b_0'):
        a = nh.to_array(i); i.CopyFrom(nh.from_array(np.ascontiguousarray(a[..., idx]), i.name))
del rec.graph.value_info[:]
rec.graph.output[0].type.tensor_type.shape.dim[2].dim_value = len(idx)
onnx.save(half(rec), f'{out}/rec.onnx'); onnx.save(half(onnx.load(f'{src}/det.onnx')), f'{out}/det.onnx')
json.dump([chars[i] for i in keep], open(f'{out}/dictionary.json', 'w'), ensure_ascii=False)
for f in ('rec', 'det'): onnx.checker.check_model(f'{out}/{f}.onnx')
print(len(keep), ''.join(chars[i] for i in keep))
