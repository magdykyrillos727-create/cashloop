import wave, struct, sys, statistics
def stats(p):
    w = wave.open(p, 'rb'); sr = w.getframerate(); n = w.getnframes(); ch = w.getnchannels(); sw = w.getsampwidth()
    data = w.readframes(n)
    if sw != 2: return {'error':'sampwidth %d'%sw}
    s = struct.unpack('<%dh' % (len(data)//2), data)
    if ch == 2: s = s[0::2]
    frames = [s[i:i+int(sr*0.03)] for i in range(0, len(s)-int(sr*0.03), int(sr*0.03))]
    rms = [ (sum(x*x for x in f)/len(f))**0.5 for f in frames ]
    peak = max(rms) or 1
    voiced = [f for f, r in zip(frames, rms) if r > peak*0.25]
    f0s = []
    lo, hi = int(sr/400), int(sr/70)   # 70-400 Hz search
    for f in voiced:
        best, bl = 0, lo
        for lag in range(lo, hi):
            c = sum(f[i]*f[i+lag] for i in range(0, len(f)-lag, 3))
            if c > best: best, bl = c, lag
        if best > 0: f0s.append(sr/bl)
    return {'sr': sr, 'ch': ch, 'seconds': round(n/sr, 2), 'voiced_frames': len(voiced), 'total_frames': len(frames),
            'median_f0_hz': round(statistics.median(f0s)) if f0s else None,
            'f0_p10_p90': (round(sorted(f0s)[len(f0s)//10]), round(sorted(f0s)[len(f0s)*9//10])) if f0s else None,
            'rms_peak': round(peak), 'rms_floor': round(min(rms))}
for p in sys.argv[1:]:
    print(p, stats(p))
