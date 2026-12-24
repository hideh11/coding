"""Convert a trusted trainer's numeric arrays to TurnCoach v1; no checkpoint loaders."""
from copy import deepcopy
from pathlib import Path
import math

if __package__:
    from . import train
else:
    import train


def export_policy(path, *, name, algorithm, samples, weights, bias, hidden_weights=None,
                  hidden_bias=None, mean=None, scale=None, demo=False):
    """Take native Python lists in output-by-input order and return the written policy.

    For input standardization z=(x-mean)/scale the transform is folded into
    the first affine layer. Pass neither for the app's original 16 features.
    Raises ValueError before writing on unsupported shapes or ranges.
    """
    hidden = hidden_weights is not None
    train.require(hidden == (hidden_bias is not None), "은닉층 행렬과 편향을 함께 지정하세요.")
    network = {"type": "mlp-tanh" if hidden else "linear", "weights": deepcopy(weights), "bias": bias}
    if hidden:
        network.update(hiddenWeights=deepcopy(hidden_weights), hiddenBias=deepcopy(hidden_bias))
    policy = {
        "format": "turncoach.policy", "version": 1, "regulation": train.REGULATION,
        "features": train.FEATURES.copy(), "name": name,
        "training": {"algorithm": algorithm, "samples": samples, "demo": demo},
        "network": network,
    }
    train.require((mean is None) == (scale is None), "평균과 스케일을 함께 지정하세요.")
    if mean is not None:
        train.vector(mean, 16, "mean")
        train.vector(scale, 16, "scale", 0, 1e12)
        train.require(all(v > 0 for v in scale), "각 scale은 0보다 커야 합니다.")
        matrix, offsets = (network["hiddenWeights"], network["hiddenBias"]) if hidden else ([weights], [bias])
        train.require(type(matrix) is list and 1 <= len(matrix) <= 64, "첫 층의 행 수를 확인하세요.")
        train.vector(offsets, len(matrix), "첫 층 편향", -1e12, 1e12)
        converted, corrected = [], []
        for row, b in zip(matrix, offsets, strict=True):
            train.vector(row, 16, "첫 층 계수", -1e12, 1e12)
            folded = [w / s for w, s in zip(row, scale, strict=True)]
            train.vector(folded, 16, "변환한 계수", -train.LIMIT, train.LIMIT)
            converted.append(folded)
            corrected.append(b - math.fsum(w * m for w, m in zip(folded, mean, strict=True)))
        if hidden:
            network.update(hiddenWeights=converted, hiddenBias=corrected)
        else:
            network.update(weights=converted[0], bias=corrected[0])
    data = train.encode_policy(policy)
    train.save(Path(path), data)
    return policy
