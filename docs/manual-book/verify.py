"""Check coverage, file dimensions, source text, and optionally OCR every tutorial image."""

import argparse
import json
import re
from pathlib import Path

from PIL import Image

from compose import HERE, SCRATCH


OBSOLETE = re.compile(r'\b(?:poin|hadiah|level\s+[123]|perjalanan\s+(?:tani|merawat)|penukaran\s+hadiah|mendaftar\s+akun)\b',re.I)


def verify(ocr):
    plan=json.loads((HERE/'tutorials.json').read_text(encoding='utf8'))
    manifest=json.loads((HERE/'slide-manifest.json').read_text(encoding='utf8'))
    area=manifest['canvas']['content']
    assert len(plan['sections'])==8
    assert len(manifest['slides'])==sum(len(group['slides']) for group in plan['sections'])
    assert manifest['total_manual_pages']==len(manifest['slides'])+7
    assert [slide['manual_page'] for slide in manifest['slides']]==list(range(6,manifest['total_manual_pages']-1))
    assert not OBSOLETE.search((HERE/'tutorials.json').read_text(encoding='utf8'))
    if ocr:
        from rapidocr_onnxruntime import RapidOCR
        read=RapidOCR(intra_op_num_threads=2,inter_op_num_threads=1)
    reports=[]
    for slide in manifest['slides']:
        asset=HERE/slide['filename']
        with Image.open(asset) as image:
            assert (image.format,image.size)==('PNG',(area['width'],area['height'])),asset
            image.verify()
        for screenshot in slide['source_screenshots']:
            assert (HERE/'screenshots'/screenshot).is_file(),screenshot
        if ocr:
            output,_=read(str(asset))
            joined='\n'.join(word for _,word,confidence in output or [] if confidence>=0.5)
            alerts=[line for line in joined.splitlines() if OBSOLETE.search(line)]
            print(asset.name,len(output or []),alerts,flush=True)
            reports.append({'filename':slide['filename'],'lines':len(output or []),'matches':alerts,'text':joined})
    assert len({slide['filename'] for slide in manifest['slides']})==len(manifest['slides'])
    assert len(list((HERE/'contact-sheets').glob('*.png')))==8
    if ocr:
        (SCRATCH/'ocr.json').write_text(json.dumps(reports,ensure_ascii=False,indent=2),encoding='utf8')
    results={'tutorial_images':len(manifest['slides']),'contact_sheets':8,
             'ocr_images':len(reports),'ocr_matches':sum(len(item['matches']) for item in reports)}
    print(json.dumps(results))
    return results


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--ocr',action='store_true')
    verify(cli.parse_args().ocr)
