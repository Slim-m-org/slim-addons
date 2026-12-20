#!/usr/bin/env python3
"""Builds the sound sheets and src/sound/clips.ts from the CC0 sources named in ../CREDITS.md.

Run: SRC=<downloads/sound dir> python3 make-sheets.py
Each sheet is one mono mp3 of levelled clips with a short gap between them; clips.ts says where each one lives.
"""
import glob, json, os, re, subprocess, sys

SRC = os.environ.get('SRC', os.path.expanduser('~/.slimm-scratch/arena10/downloads/sound'))
OUT = os.path.dirname(os.path.abspath(__file__))
WORK = os.environ.get('WORK', os.path.expanduser('~/.slimm-scratch/arena10/tmp/sound/work'))
RATE = 44100
GAP = 0.1
os.makedirs(WORK, exist_ok=True)

def src(p):
    if p.startswith('@'):
        return f'{WORK}/{p[1:]}'
    m = glob.glob(f'{SRC}/{p}')
    if len(m) != 1:
        sys.exit(f'source {p}: {len(m)} matches')
    return m[0]

def ff(args):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-v', 'error', '-y'] + args, capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stderr)

def levels(wav):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', wav, '-af', 'astats', '-f', 'null', '-'], capture_output=True, text=True).stderr
    overall = r[r.index('Overall'):]
    rms = re.search(r'RMS level dB: ([\-\d.inf]+)', overall).group(1)
    pk = re.search(r'Peak level dB: ([\-\d.inf]+)', overall).group(1)
    return float(rms), float(pk)

def duration(wav):
    return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav], capture_output=True, text=True).stdout)

# One clip: name, source glob, start, length, options.
# o: hp/lp cut-offs, mode 'rms' (level to `at` dB RMS) or 'peak', db trim, tail (reverb) , loop (seamless crossfade length)
def clip(idx, name, path, start, dur, **o):
    wav = f'{WORK}/{idx:03d}_{name}.wav'
    chain = ['aformat=channel_layouts=mono', f'aresample={RATE}']
    if o.get('hp'): chain.append(f"highpass=f={o['hp']}")
    if o.get('lp'): chain += [f"lowpass=f={o['lp']}"] * 2
    if o.get('tail'): chain.append('aecho=0.8:0.6:70|140|260:0.35|0.25|0.15')
    pre = f'{WORK}/pre.wav'
    ff(['-ss', str(start), '-t', str(dur), '-i', src(path), '-af', ','.join(chain), '-ar', str(RATE), '-ac', '1', pre])
    n = duration(pre)
    x = o.get('loop')
    if x:
        ff(['-i', pre, '-filter_complex', f'[0]atrim=start={x}:end={n - x},asetpts=PTS-STARTPTS[m];[0]atrim=start={n - x}:end={n},asetpts=PTS-STARTPTS[a];[0]atrim=start=0:end={x},asetpts=PTS-STARTPTS[b];[a][b]acrossfade=d={x}[xf];[m][xf]concat=n=2:v=0:a=1', '-ar', str(RATE), f'{WORK}/pre2.wav'])
        os.replace(f'{WORK}/pre2.wav', pre)
        n = duration(pre)
    rms, pk = levels(pre)
    if o.get('mode', 'rms') == 'peak':
        gain = o.get('at', -2.0) - pk
    else:
        gain = min(o.get('at', -20.0) - rms, -1.5 - pk)
    gain = min(gain, o.get('maxgain', 30)) + o.get('db', 0)
    fade = 0 if x else min(0.06, n * 0.3)
    f = f'volume={gain}dB'
    if not x:
        f += f',afade=t=in:d=0.003,afade=t=out:st={n - fade}:d={fade}'
    ff(['-i', pre, '-af', f, '-ar', str(RATE), '-ac', '1', wav])
    return wav, round(gain, 1), round(rms + gain, 1)

def horde():
    # A far-off crowd: six moans laid over each other at odd offsets, dulled and smeared.
    ghoul = src('hungry-ghoul/hungry-ghoul_0.ogg')
    mouth = src('zombie-moans/*.ogg')
    offs = [(ghoul, 2.28, 0.0), (mouth, 0.2, 1.7), (ghoul, 11.87, 3.1), (mouth, 3.7, 4.6), (ghoul, 15.1, 6.2), (ghoul, 28.4, 8.0), (mouth, 10.4, 9.1)]
    args, fl = [], ''
    for i, (f, s, at) in enumerate(offs):
        args += ['-ss', str(s), '-t', '2.4', '-i', f]
        fl += f'[{i}]aformat=channel_layouts=mono,aresample={RATE},afade=t=in:d=0.5,afade=t=out:st=1.9:d=0.5,adelay={int(at * 1000)}[a{i}];'
    fl += ''.join(f'[a{i}]' for i in range(len(offs))) + f'amix=inputs={len(offs)}:normalize=0,lowpass=f=1200,aecho=0.8:0.7:120|260|470:0.4|0.3|0.2,apad=whole_dur=12,atrim=0:12'
    ff(args + ['-filter_complex', fl, f'{WORK}/horde.wav'])

horde()
SHEETS = json.load(open(os.path.join(OUT, 'manifest.json')))
table = {}
report = []
total = 0.0
for si, sheet in enumerate(SHEETS):
    wavs, pos, i = [], 0.0, 0
    for g in sheet['clips']:
        name, path, start, dur = g[:4]
        o = {**sheet.get('defaults', {}), **(g[4] if len(g) > 4 else {})}
        wav, gain, lvl = clip(si * 1000 + i, name, path, start, dur, **o)
        d = duration(wav)
        table.setdefault(name, []).append([si, round(pos, 3), round(d, 3), o.get('rate', 1), o.get('gain', 1)])
        report.append(f'{name:12} {os.path.basename(path):42} {start:6.2f}+{dur:<5} gain {gain:6.1f} dB rms {lvl:6.1f}')
        wavs.append((wav, d))
        pos += d + GAP
        i += 1
    lst = f'{WORK}/sheet{si}.txt'
    gapwav = f'{WORK}/gap.wav'
    ff(['-f', 'lavfi', '-i', f'anullsrc=r={RATE}:cl=mono', '-t', str(GAP), gapwav])
    with open(lst, 'w') as fh:
        for w, _ in wavs:
            fh.write(f"file '{w}'\nfile '{gapwav}'\n")
    full = f'{WORK}/sheet{si}.wav'
    ff(['-f', 'concat', '-safe', '0', '-i', lst, '-ar', str(RATE), full])
    ff(['-i', full, '-codec:a', 'libmp3lame', '-b:a', sheet['bitrate'], '-ar', str(sheet.get('rate', RATE)), '-ac', '1', f"{OUT}/{sheet['file']}"])
    secs = pos
    total += secs
    print(f"{sheet['file']}: {secs:.1f} s, {os.path.getsize(OUT + '/' + sheet['file']) / 1024:.0f} KB")
print('\n'.join(report))
print(f'total {total:.1f} s, decoded at 48 kHz about {total * 48000 * 4 / 1e6:.1f} MB')
files = [s['file'] for s in SHEETS]
ts = ['// Generated by assets/sounds/make-sheets.py: where each recorded clip sits in its sheet.', '',
      f'export const SHEET_FILES = {json.dumps(files)};', '',
      '// Per name: [sheet, start s, length s, rate, gain].',
      'export const CLIPS: Record<string, Array<[number, number, number, number, number]>> = {']
for k, v in table.items():
    ts.append(f'  {json.dumps(k)}: {json.dumps(v)},')
ts.append('};')
open(os.path.join(OUT, '../../src/sound/clips.ts'), 'w').write('\n'.join(ts) + '\n')
