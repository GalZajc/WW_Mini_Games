"""The network of a driver. It looks at itself and at every other car by the same small network, keeps the strongest and the mean answer, and decides."""
import torch
from torch import nn
from sim import NSELF, NOTHER

KEY = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 18, 24, 25, 26, 27, 12]  # what of itself it sees together with each other car
HEADS = [3, 5, 2, 2]                                             # throttle, steering, turbo, flying


class Net(nn.Module):
    def __init__(self, out, encoder, hidden, last=0.01):
        super().__init__(); self.a = nn.Linear(NOTHER + len(KEY), encoder); self.b = nn.Linear(encoder, encoder); self.c = nn.Linear(NSELF + 2 * encoder, hidden); self.d = nn.Linear(hidden, hidden); self.e = nn.Linear(hidden, out); self.register_buffer('key', torch.tensor(KEY), persistent=False)
        for m, g in ((self.a, 1.4), (self.b, 1.4), (self.c, 1.4), (self.d, 1.4), (self.e, last)): nn.init.orthogonal_(m.weight, g); nn.init.zeros_(m.bias)
    def forward(self, me, others, num):
        """me [n, NSELF]; others [m, NOTHER]: those of the first car, of the second …; num [n]: how many each of them sees."""
        r = torch.repeat_interleave(num, output_size=len(others)); q = torch.relu(self.b(torch.relu(self.a(torch.cat((others, me[r][:, self.key]), 1))))); z = q.new_zeros(len(me), q.shape[1]); most = z.scatter_reduce(0, r[:, None].expand_as(q), q, 'amax'); mean = z.index_add(0, r, q) / num.clamp_min(1)[:, None].to(q.dtype)
        return self.e(torch.relu(self.d(torch.relu(self.c(torch.cat((me, most, mean), 1))))))


def rows(first, num, j):
    """Where the others of the cars j are, when car k has num[k] of them from first[k]."""
    n = num[j]; end = n.cumsum(0); return torch.repeat_interleave(first[j] - end + n, n) + torch.arange(int(end[-1]) if len(j) else 0, device=j.device)

def split(logits): return torch.split(logits, HEADS, 1)

def sample(logits):
    """Choices [n, 4] and their log-probability."""
    A = []; P = 0
    for l in split(logits): l = torch.log_softmax(l, 1); a = torch.argmax(l - torch.log(-torch.log(torch.rand_like(l).clamp(1e-10, 1 - 1e-7))), 1, keepdim=True); A.append(a); P = P + l.gather(1, a)
    return torch.cat(A, 1), P[:, 0]

def judge(logits, act):
    """Log-probability of choices and the entropy."""
    P = 0; H = 0
    for k, l in enumerate(split(logits)): l = torch.log_softmax(l, 1); P = P + l.gather(1, act[:, k:k + 1])[:, 0]; H = H - (l.exp() * l).sum(1)
    return P, H
