"""Times one learning step of the network in several ways."""
import time, torch
from brain import Net
from sim import NOTHER, NSELF
d = 'cuda'; n = 49152; torch.backends.cuda.matmul.allow_tf32 = True; me = torch.randn(n, NSELF, device=d); ot = torch.randn(n, 7, NOTHER, device=d); c = torch.randint(1, 7, (n, 1), device=d).clamp_max(5); mask = (torch.arange(7, device=d)[None] < c).float()
def packed(net, me, others, mask):
    r, k = mask.nonzero(as_tuple=True); q = torch.relu(net.b(torch.relu(net.a(torch.cat((others[r, k], me[r][:, net.key]), 1))))); z = q.new_zeros(len(me), q.shape[1]); mean = z.index_add(0, r, q) / mask.sum(1, keepdim=True).clamp_min(1).to(q.dtype); most = z.scatter_reduce(0, r[:, None].expand_as(q), q, 'amax'); return net.e(torch.relu(net.d(torch.relu(net.c(torch.cat((me, most, mean), 1))))))
for hidden in (256,):
    for name, f, amp in (('masked', lambda net, *a: net(*a), False), ('masked half', lambda net, *a: net(*a), True), ('packed', packed, False), ('packed half', packed, True)):
        net = Net(12, 96, hidden).to(d); opt = torch.optim.Adam(net.parameters(), fused=True)
        for i in range(25):
            if i == 5: torch.cuda.synchronize(); t = time.perf_counter()
            with torch.autocast('cuda', torch.float16, enabled=amp): y = f(net, me, ot, mask)
            y.float().square().mean().backward(); opt.step(); opt.zero_grad()
        torch.cuda.synchronize(); a = (time.perf_counter() - t) / 20
        with torch.no_grad(), torch.autocast('cuda', torch.float16, enabled=amp):
            t = time.perf_counter(); [f(net, me, ot, mask) for _ in range(20)]; torch.cuda.synchronize(); b = (time.perf_counter() - t) / 20
        print(f'{name:12s} hidden {hidden}: learn {a * 1e3:.1f} ms, think {b * 1e3:.1f} ms', flush=True)
i = torch.randperm(1048576, device=d); big = torch.randn(1048576, 7, NOTHER, device=d); torch.cuda.synchronize(); t = time.perf_counter(); [big[i[:n]] for _ in range(20)]; torch.cuda.synchronize(); print('fetch', (time.perf_counter() - t) / 20 * 1e3, 'ms')
