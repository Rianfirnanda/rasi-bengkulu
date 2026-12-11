"""RASI Bengkulu: TimesFM runner.

Reads one JSON request from stdin and writes one JSON response to stdout.
Request:  {"mode": "forecast"|"warmup", "model": "2.5"|"3.0", "series": [[...], ...], "horizon": 12}
Response: {"ok": true, "point": [[...]], "lower": [[...]], "upper": [[...]]}  (lower/upper = 10th/90th percentile)
"""
import json
import sys


OUT_PATH = None


def out(obj):
    text = json.dumps(obj)
    if OUT_PATH:
        # The result goes to a file: some libraries can break the stdout pipe on Windows.
        with open(OUT_PATH, "w", encoding="utf-8") as f:
            f.write(text)
        return
    sys.stdout.write(text)
    sys.stdout.flush()


def run_25(req):
    import numpy as np
    import timesfm
    import torch

    torch.set_float32_matmul_precision("high")
    model = timesfm.TimesFM_2p5_200M_torch.from_pretrained("google/timesfm-2.5-200m-pytorch")
    horizon = int(req.get("horizon", 12))
    max_h = max(128, ((horizon + 127) // 128) * 128)
    model.compile(
        timesfm.ForecastConfig(
            max_context=1024,
            max_horizon=max_h,
            normalize_inputs=True,
            use_continuous_quantile_head=True,
            force_flip_invariance=True,
            infer_is_positive=bool(req.get("positive", True)),
            fix_quantile_crossing=True,
        )
    )
    if req.get("mode") == "warmup":
        return {"ok": True}
    inputs = [np.asarray(s, dtype=np.float32) for s in req["series"]]
    point, quant = model.forecast(horizon=horizon, inputs=inputs)
    point = np.asarray(point)
    quant = np.asarray(quant)
    # quant[..., 0] is the mean, then the 10th ... 90th percentiles.
    return {
        "ok": True,
        "point": point[:, :horizon].tolist(),
        "lower": quant[:, :horizon, 1].tolist(),
        "upper": quant[:, :horizon, 9].tolist(),
    }


def run_30(req):
    import numpy as np
    from timesfm3 import ModelConfig, TimesFM3Evaluator

    config = ModelConfig(checkpoint_path="google/timesfm-3.0-pytorch", per_core_batch_size=32, device="cpu")
    forecaster = TimesFM3Evaluator(config)
    if req.get("mode") == "warmup":
        return {"ok": True}
    horizon = int(req.get("horizon", 12))
    inputs = [np.asarray(s, dtype=np.float32) for s in req["series"]]
    outputs = list(forecaster.predict_batch(inputs, horizon=horizon, return_quantiles=True, use_symmetric_averaging=False))
    point, lower, upper = [], [], []
    for o in outputs:
        q = np.asarray(o.quantiles)
        point.append(np.asarray(o.forecast)[:horizon].tolist())
        lower.append(q[:horizon, 0].tolist())
        upper.append(q[:horizon, 8].tolist())
    return {"ok": True, "point": point, "lower": lower, "upper": upper}


def main():
    global OUT_PATH
    try:
        req = json.load(sys.stdin)
        OUT_PATH = req.get("out")
        if OUT_PATH:
            sys.stdout = sys.stderr
        result = run_30(req) if req.get("model") == "3.0" else run_25(req)
        out(result)
    except Exception as exc:  # report every failure as JSON so RASI can explain it
        out({"ok": False, "error": f"{type(exc).__name__}: {exc}"})
        sys.exit(1)


if __name__ == "__main__":
    main()
