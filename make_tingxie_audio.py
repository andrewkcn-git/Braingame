"""Makes the Ting Xie MP3s in audio/f and audio/m, named the same way Brain Game names its files."""
import asyncio, json, os, re, sys

VOICES = {'f': 'zh-CN-XiaoxiaoNeural', 'm': 'zh-CN-YunxiNeural'}

def audio_hash(lang, text):
    h1, h2 = 0x811c9dc5, 0x9e3779b9
    for b in (lang + '|' + text).encode('utf-8'):
        h1 = ((h1 ^ b) * 0x01000193) & 0xffffffff
        h2 = ((h2 ^ b) * 0x01000193) & 0xffffffff
    return ('%08x%08x' % (h1, h2))[:10]

def texts():
    src = open('tingxie.html', encoding='utf-8').read()
    ctx = json.loads(re.search(r'const TX_CTX=(.*);\n', src).group(1))
    bank = json.loads(re.search(r'const TX_BANK=(\[.*?\n\]);', src, re.S).group(1))
    out = set()
    for char, word in ctx.items():
        out |= {word + '的' + char, word}
    for w in bank:
        out |= {w['word'], w['sentence']}
    return sorted(out)

async def main():
    import edge_tts
    gate, failed = asyncio.Semaphore(4), []

    async def one(g, text):
        path = 'audio/%s/%s.mp3' % (g, audio_hash('zh', text))
        if os.path.exists(path):
            return
        async with gate:
            for attempt in range(3):
                try:
                    await edge_tts.Communicate(text, VOICES[g]).save(path + '.part')
                    os.replace(path + '.part', path)
                    return
                except Exception as e:
                    error = e
                    await asyncio.sleep(3 * (attempt + 1))
            if os.path.exists(path + '.part'):
                os.remove(path + '.part')
            failed.append((text, str(error)))

    for g in VOICES:
        os.makedirs('audio/' + g, exist_ok=True)
    await asyncio.gather(*(one(g, t) for g in VOICES for t in texts()))
    print('Failed:', len(failed), failed[:5])
    if failed:
        sys.exit(1)

if __name__ == '__main__':
    asyncio.run(main())
