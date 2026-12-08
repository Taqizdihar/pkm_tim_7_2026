"""Create a local review PDF while retaining the seven reference pages as PDF pages."""

import argparse
from io import BytesIO
from pathlib import Path
import json

import pymupdf
from PIL import Image, ImageDraw, ImageFont

from compose import HERE, SCRATCH


def image_bytes(image):
    result=BytesIO()
    image.save(result,format='PNG',optimize=True)
    return result.getvalue()


def main(reference):
    manifest=json.loads((HERE/'slide-manifest.json').read_text(encoding='utf8'))
    data=manifest['canvas']
    area=data['content']
    with pymupdf.open(reference) as pdf, pymupdf.open() as review:
        original=pdf[3]
        factor=data['width']/original.rect.width
        raw=original.get_pixmap(matrix=pymupdf.Matrix(factor,factor),alpha=False)
        chrome=Image.frombytes('RGB',(raw.width,raw.height),raw.samples)
        draw=ImageDraw.Draw(chrome)
        draw.rectangle((area['x'],165,data['width']-area['x'],1006),fill='#f8f7ee')
        fill=chrome.getpixel((1705,1040))
        draw.rectangle((1735,1021,1904,1070),fill=fill)
        chrome.save(SCRATCH/'canva-chrome.png',optimize=True)
        editable=chrome.copy()
        header_fill=chrome.getpixel((1025,86))
        ImageDraw.Draw(editable).rectangle((1050,30,1885,153),fill=header_fill)
        editable.save(SCRATCH/'canva-chrome-editable.png',optimize=True)

        review.insert_pdf(pdf,from_page=0,to_page=4)
        for slide in manifest['slides']:
            image=chrome.copy()
            with Image.open(HERE/slide['filename']) as body:
                image.paste(body,(area['x'],area['y']))
            number=f"{slide['manual_page']:02d} /{manifest['total_manual_pages']}"
            face=ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf',26)
            ImageDraw.Draw(image).text((1840,1049),number,fill='#346d50',font=face,anchor='rm')
            new=review.new_page(width=original.rect.width,height=original.rect.height)
            new.insert_image(new.rect,stream=image_bytes(image))
        review.insert_pdf(pdf,from_page=25,to_page=26)
        assert len(review)==manifest['total_manual_pages']
        review.set_metadata({'title':'Manual Book Virtual Farm Dewi Sri - pratinjau Phase 12A'})
        review.save(SCRATCH/'manual-pratinjau-12a.pdf',garbage=4,deflate=True)


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('reference',type=Path)
    main(cli.parse_args().reference)
