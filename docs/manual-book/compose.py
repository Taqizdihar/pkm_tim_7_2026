"""Compose the tutorial content area from Playwright screenshots and Indonesian copy."""

import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps


HERE = Path(__file__).resolve().parent
SCRATCH = HERE.parents[1] / '.artifacts' / 'phase12a'
PLAN = json.loads((HERE / 'tutorials.json').read_text(encoding='utf-8'))
FONT_DIR = Path('C:/Windows/Fonts')
CREAM = '#f8f7ee'
INK = '#26352e'
MUTED = '#536358'
FOREST = '#215e47'
LINE = '#c8d3c3'
PAPER = '#fcfcf6'
ORANGE = '#a3471e'
W = PLAN['canvas']['content']['width']
H = PLAN['canvas']['content']['height']
CALLOUTS = {
    'menu-utama': {'home': {}},
    'beranda': {'home': {1:1,2:2},'shortcuts': {1:3}},
    'pintasan': {'shortcuts': {1:1,2:2,3:3},'guide': {}},
    'membuka-aplikasi': {'landing': {1:2}},
    'pet-saya': {'pet-library': {},'pet-search': {1:3,2:3,3:3}},
    'pilih-kategori-dan-jenis': {'pet-category': {1:1},'pet-main': {1:2}},
    'spesies-utama-dan-tambahan': {'pet-main': {1:1},'pet-additional-livestock': {2:2},'pet-additional-plant': {2:2}},
    'individual-kelompok': {'pet-group': {3:1,4:3,5:3},'pet-save': {6:4,7:4}},
    'detail-dan-ubah': {'pet-detail': {1:1,2:1},'pet-edit': {2:2,3:3}},
    'kondisi': {'home': {2:1},'pet-condition': {2:2}},
    'mencatat-perawatan': {'care-actions': {1:1},'care-record': {2:2,3:3,4:4}},
    'rawat-bersama': {'bulk-choices': {1:1,2:2},'bulk-save': {3:3,4:4}},
    'arsip-dan-pulihkan': {'pet-archive': {2:2,3:3},'pet-restore': {4:4}},
    'kalender-dan-filter': {'schedule-calendar': {2:2,3:1},'schedule-month': {1:1},'schedule-filters': {2:3}},
    'tambah-jadwal': {'schedule-add': {1:1,2:1},'schedule-repeat': {3:2,4:2},'schedule-save': {5:3,6:3}},
    'catat-kegiatan-jadwal': {'schedule-filters': {},'schedule-occurrence': {3:3}},
    'notifikasi': {'notifications': {1:1},'preferences': {2:3}},
    'mencari-tutorial': {'tutorial-library': {1:1,2:2},'tutorial-player': {1:3,2:3}},
    'menonton-dan-menyelesaikan': {'tutorial-controls': {3:1,4:1},'tutorial-finish': {3:3},'tutorial-progress': {4:3}},
    'konsultasi-foto': {'chat-photo-picker': {1:2,2:2},'chat-photo-details': {3:3,4:3,5:4}},
    'profil-akun': {'profile': {1:1,2:1},'profile-edit': {1:2,2:2,3:2}},
    'preferensi-dan-keluar': {'preferences': {1:1,2:2},'profile-logout': {1:3}},
    'masuk-admin': {'admin-login': {1:2,2:2,3:2},'admin-dashboard': {1:3,2:3}},
    'membuat-akun-anggota': {'admin-members': {1:1},'admin-member-form': {2:2,3:3}},
    'kategori-dan-katalog': {'admin-category': {1:1,2:1,3:1},'admin-species': {1:2,2:3,3:3}},
    'ilustrasi-dan-terbit': {'admin-media': {1:1,2:2},'admin-species': {3:3}},
    'panduan-dan-keamanan': {'admin-guides': {1:1,2:2,3:2}},
}


def font(size, bold=False):
    return ImageFont.truetype(str(FONT_DIR / ('segoeuib.ttf' if bold else 'segoeui.ttf')), size)


def wrap(draw, content, face, limit):
    lines, line = [], ''
    for word in content.split():
        next_line = f'{line} {word}'.strip()
        if line and draw.textlength(next_line, font=face) > limit:
            lines.append(line)
            line = word
        else:
            line = next_line
    return [*lines, line] if line else lines


def write(draw, text, x, y, limit, size, color=INK, bold=False, leading=None):
    face = font(size, bold)
    lines = wrap(draw, text, face, limit)
    gap = leading or round(size * 1.25)
    for i, line in enumerate(lines):
        draw.text((x, y + i * gap), line, color, font=face, anchor='lt')
    return y + len(lines) * gap


def badge(draw, number, x, y, radius):
    draw.ellipse((x-radius, y-radius, x+radius, y+radius), fill=ORANGE, outline=PAPER, width=2)
    draw.text((x, y-1), str(number), font=font(round(radius * 1.12), True), fill='white', anchor='mm')


def pictogram(draw, x, y):
    draw.arc((x-56,y-12,x+48,y+144),195,313,fill='#d6e2ce',width=3)
    draw.line((x,y+103,x+25,y),fill='#d6e2ce',width=3)
    draw.ellipse((x-35,y+31,x-5,y+51),fill='#e1ead8')
    draw.ellipse((x+14,y+17,x+53,y+39),fill='#e1ead8')
    draw.ellipse((x+15,y+61,x+58,y+82),fill='#e1ead8')


def crop_panel(ref, capture, size, marks):
    raw = Image.open(HERE / 'screenshots' / capture['file']).convert('RGB')
    l,t,r,b = ref.get('crop',(0,0,1,1))
    image = raw.crop((int(l*raw.width),int(t*raw.height),int(r*raw.width),int(b*raw.height)))
    image = ImageOps.contain(image,size,Image.Resampling.LANCZOS)
    draw = ImageDraw.Draw(image)
    for mark in capture['marks']:
        number = mark['number'] if marks is None else marks.get(mark['number'])
        if not number or ('marks' in ref and mark['number'] not in ref['marks']):
            continue
        x,y,w,h = (mark[k] for k in ('x','y','w','h'))
        if x+w < l or x > r or y+h < t or y > b or w * h > 0.45:
            continue
        x0 = max(2,round((x-l)/(r-l)*image.width))
        y0 = max(2,round((y-t)/(b-t)*image.height))
        x1 = min(image.width-2,round((x+w-l)/(r-l)*image.width))
        y1 = min(image.height-2,round((y+h-t)/(b-t)*image.height))
        if x1-x0 < 22 or y1-y0 < 12:
            continue
        draw.rounded_rectangle((x0,y0,x1,y1),radius=7,outline=ORANGE,width=3)
        cx=max(15,min(image.width-15,x1-14)); cy=max(14,min(image.height-14,y0-3))
        badge(draw,number,cx,cy,13)
    return image


def place(canvas,panel,x,y):
    dw,dh=panel.size
    draw=ImageDraw.Draw(canvas)
    draw.rounded_rectangle((x-8,y-7,x+dw+8,y+dh+9),radius=17,fill='#e7ebdf',outline=LINE,width=2)
    mask=Image.new('L',(dw,dh))
    ImageDraw.Draw(mask).rounded_rectangle((0,0,dw,dh),radius=11,fill=255)
    canvas.paste(panel,(x,y),mask)


def render(slide,captures,administrator=False):
    image=Image.new('RGB',(W,H),CREAM)
    draw=ImageDraw.Draw(image)
    pictogram(draw,W-88,22)
    group=slide['section_title']
    if administrator:
        draw.rounded_rectangle((28,14,340,51),radius=16,fill='#dfeadd')
        draw.text((45,22),'KHUSUS PENGELOLA',FOREST,font=font(22,True),anchor='lt')
    else:
        draw.text((30,22),group,FOREST,font=font(24,True),anchor='lt')
    title_size=56 if len(slide['title'])<43 else 51
    y=write(draw,slide['title'],27,64,W-100,title_size,FOREST,True)
    y=write(draw,slide['intro'],30,y+6,W-100,30,MUTED)+25

    available=[(ref,captures[ref['shot']]) for ref in slide['images'] if ref['shot'] in captures]
    assert available, f"{slide['id']}: no screenshot"
    single_wide=len(available)==1 and administrator
    text_w=680 if (len(available)>1 or single_wide) else 920
    right_x=text_w+57
    right_w=W-right_x-20
    card_body=31
    inset=100
    step_lines=[wrap(draw,step,font(card_body),text_w-inset-24) for step in slide['steps']]
    heights=[max(78,len(lines)*38+30) for lines in step_lines]
    note_lines=wrap(draw,slide.get('note',''),font(26),text_w-49)
    gap=12
    if y+sum(heights)+gap*len(heights)+len(note_lines)*33+20>H-12:
        card_body=28
        step_lines=[wrap(draw,step,font(card_body),text_w-inset-24) for step in slide['steps']]
        heights=[max(70,len(lines)*34+24) for lines in step_lines]
    for idx,(step,height) in enumerate(zip(slide['steps'],heights),1):
        draw.rounded_rectangle((30,y+3,text_w+30,y+height+4),radius=18,fill='#e9ede0')
        draw.rounded_rectangle((28,y,text_w+28,y+height),radius=18,fill=PAPER,outline=LINE,width=2)
        badge(draw,idx,66,y+height//2,24)
        lines=step_lines[idx-1]
        line_gap=round(card_body*1.22)
        top=y+max(10,(height-(len(lines)-1)*line_gap-card_body)//2)
        end=write(draw,step,105,top,text_w-inset-24,card_body,leading=line_gap)
        assert end-line_gap+card_body <= y+height, slide['id']
        y+=height+gap
    if note_lines:
        y=write(draw,slide['note'],40,y+7,text_w-49,26,MUTED,leading=33)
    assert y <= H-8, f"{slide['id']}: text height {y}"

    panel_top=200
    panel_height=570
    callouts=CALLOUTS.get(slide['id'],{})
    assert all(1<=number<=len(slide['steps']) for mapping in callouts.values() for number in mapping.values()),slide['id']
    if administrator and len(available)==2:
        # Admin forms are desktop captures. Stacking them keeps their labels larger.
        for i,(ref,capture) in enumerate(available):
            panel=crop_panel(ref,capture,(right_w-12,264),callouts.get(ref['shot']))
            x=right_x+(right_w-panel.width)//2
            py=panel_top+i*292+(264-panel.height)//2
            place(image,panel,x,py)
    else:
        column=(right_w-28*(len(available)-1))//len(available)
        for i,(ref,capture) in enumerate(available):
            panel=crop_panel(ref,capture,(column-12,panel_height),callouts.get(ref['shot']))
            x=right_x+i*(column+28)+(column-panel.width)//2
            py=panel_top+(panel_height-panel.height)//2
            place(image,panel,x,py)
    return image


def generate(contact,examples,partial):
    index=json.loads((HERE/'screenshot-index.json').read_text(encoding='utf-8'))
    captures=index['captured']
    physical=5
    rows=[]
    for section,group in enumerate(PLAN['sections'],1):
        folder=group['folder']
        output=HERE/'generated'/folder
        output.mkdir(parents=True,exist_ok=True)
        files=[]
        for i,slide in enumerate(group['slides'],1):
            physical+=1
            slide['section_title']=group['title']
            if examples and slide['id'] not in {'pet-saya','pilih-kategori-dan-jenis','tambah-jadwal','konsultasi-teks'}:
                continue
            filename=f'{section:02d}-{i:02d}-{slide["id"]}.png'
            valid=[captures[ref['shot']] for ref in slide['images'] if ref['shot'] in captures]
            if len(valid)!=len(slide['images']) and partial:
                print('Awaiting capture',filename, [ref['shot'] for ref in slide['images'] if ref['shot'] not in captures])
                if not valid:
                    continue
            else:
                missing=[ref['shot'] for ref in slide['images'] if ref['shot'] not in captures]
                assert not missing, (filename,missing)
            image=render(slide,captures,administrator=section==8)
            path=output/filename
            image.save(path,optimize=True)
            files.append(path)
            rows.append({'section':group['title'],'section_number':section,'slide_number':i,'manual_page':physical,
                         'title':slide['title'],'filename':path.relative_to(HERE).as_posix(),'feature':slide['intro'],
                         'source_screenshots':[cap['file'] for cap in valid],
                         'source_ui_routes':sorted({cap['route'] for cap in valid}),
                         'verification':'local-ui','canva_upload':'not-uploaded'})
        if contact and files:
            overview=Image.new('RGB',(1280,((len(files)+1)//2)*324),'#e9eee4')
            draw=ImageDraw.Draw(overview)
            for j,path in enumerate(files):
                x=(j%2)*640+12; y=(j//2)*324+10
                overview.paste(ImageOps.contain(Image.open(path),(616,280)),(x,y))
                draw.text((x,y+284),path.stem,FOREST,font=font(19,True))
            sheet=HERE/'contact-sheets'/f'{folder}.png'
            sheet.parent.mkdir(exist_ok=True)
            overview.save(sheet,optimize=True)
    if not examples and not partial:
        (HERE/'slide-manifest.json').write_text(json.dumps({'canvas':PLAN['canvas'],'tutorial_pages':len(rows),
            'total_manual_pages':physical+2,'slides':rows},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--examples',action='store_true')
    parser.add_argument('--partial',action='store_true')
    parser.add_argument('--contact',action='store_true')
    args=parser.parse_args()
    generate(args.contact,args.examples,args.partial)
