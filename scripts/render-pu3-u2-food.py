from pathlib import Path
import json, re
from PIL import Image, ImageDraw, ImageFont
ROOT=Path(__file__).resolve().parents[1]
A=ROOT/'preview_notes_assets'/'pu3-u2-food'
D=json.loads((A/'authoring.json').read_text(encoding='utf-8-sig'))
TEXT={r[0]:r[1:] for r in D['content']}
GROUPS=[
 ('intro','Start here',['title','i1','i2','i3','i4'],1022,1,'#375e69',{'i1':['a meal'],'i3':['macronutrients']}),
 ('protein','Protein',['p1','p2','p3','p4'],920,2,'#28688f',{'p1':['Protein'],'p2':['muscles']}),
 ('carbs','Carbs',['c1','c2','c3','c4','c5','c6'],1022,3,'#785323',{'c1':['Carbs','energy'],'c4':['sweet drinks'],'c5':['once in a while']}),
 ('fats','Fats',['f1','f2','f3','f4','f5','f6'],1022,4,'#91462b',{'f1':['Fats']}),
 ('diagram','Understanding the diagram',['e1','e2','e3','e4'],1022,0,'#375e69',{})
]
W=1080
def font(name,sz):
 return ImageFont.truetype(str(Path(r'C:\Windows\Fonts')/name),sz)
body=font('georgia.ttf',36); strong=font('georgiab.ttf',37); title=font('georgiab.ttf',75)
idxfont=font('arialbd.ttf',21)
def row_advance(text,f,offset):
 # Include the next glyph when measuring so the boundary retains kerning.
 if offset == 0: return 0
 if offset == len(text): return f.getlength(text)
 return f.getlength(text[:offset+1])-f.getlength(text[offset])

def boxes_for(records,start,end,text,f,gap=False):
 out=[]
 for a,b,left,baseline in records:
  lo,hi=max(a,start),min(b,end)
  if lo>=hi: continue
  line=text[a:b]
  ink=f.getbbox(line,anchor='ls')
  x=left+row_advance(line,f,lo-a)
  right=left+row_advance(line,f,hi-a)
  if not gap:
   if lo==a: x=min(x,left+ink[0])
   if hi==b: right=max(right,left+ink[2])
  # The row baseline is common even when the selected text has no
  # ascender/descender. Gap x-edges stay between separate glyphs, so they
  # never extend to the following punctuation.
  top=baseline+ink[1]-1
  bottom=baseline+ink[3]+1
  pad=0 if gap else 1.5
  out.append([round(x-pad,2),round(top,2),round(right-x+2*pad,2),round(bottom-top,2)])
 return out

def rows_for(text,f,left,y,step,right_at):
 ranges=[]
 words=list(re.finditer(r'\S+',text))
 a=b=words[0].start()
 for m in words:
  if b>a and left+f.getlength(text[a:m.end()])>right_at(y):
   ranges.append((a,b,left,y+f.getmetrics()[0]))
   a=m.start()
   y+=step
  b=m.end()
 ranges.append((a,b,left,y+f.getmetrics()[0]))
 return ranges,y

def draw():
 manifest=[]
 for key,label,ids,limit,art,color,gap_map in GROUPS:
  im=Image.new('RGB',(W,880),'#fffaf0')
  d=ImageDraw.Draw(im)
  d.rounded_rectangle((5,5,W-6,874),22,fill='#fffaf0')
  left=53; y=38; data=[]; gaps=[]; answers=[]
  if art:
   pic=Image.open(A/f'art-word-{art:02}.webp').convert('RGB')
   pic.thumbnail((220,220))
   if key=='intro':
    im.paste(pic,(W-273,33))
    limit=780
   else: im.paste(pic,(W-254,32));limit=min(limit,W-266)
  for id in ids:
   text,zh=TEXT[id]
   f=title if id=='title' else strong if id in {'p1','c1','f1'} else body
   step=89 if id=='title' else 47
   right_at=lambda line_y: limit if id=='title' or (art and line_y<261) else W-55
   records,y=rows_for(text,f,left,y,step,right_at)
   ink=color if f!=body else '#292722'
   for a,b,x,baseline in records:
    d.text((x,baseline),text[a:b],fill=ink,font=f,anchor='ls')
   data.append({'id':id,'text':text,'zh':zh,'hotspots':boxes_for(records,0,len(text),text,f),'audio':'macro-'+id+'.mp3'})
   for phrase in gap_map.get(id,[]):
    pos=text.index(phrase); end=pos+len(phrase)
    b=boxes_for(records,pos,end,text,f,gap=True)
    fragments=[text[max(a,pos):min(r,end)] for a,r,_,_ in records if a<end and r>pos]
    assert ' '.join(fragments)==phrase
    gaps.append([box+[fragment] for box,fragment in zip(b,fragments,strict=True)])
    answers.append(phrase)
   y+=step+(14 if id=='title' else 4)
  H=y+35
  assert H<877
  im=im.crop((0,0,W,H))
  d=ImageDraw.Draw(im)
  d.rounded_rectangle((9,9,W-10,H-10),19,outline=color,width=3)
  im.save(A/f'article-{key}.webp',quality=90,method=6)
  manifest.append({'image':f'article-{key}.webp','title':label,'dimensions':[W,H],'sentences':data,'gaps':gaps,'answers':answers})
 (A/'article-data.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

def draw_thumbs():
 src=Path(r'D:\coding\html games\books')
 import fitz
 thumbs=ROOT/'images'/'notes_thumbs'
 for book,idx,label in [('SB',23,'pb-p24'),('SB',24,'pb-p25'),('AB',22,'ab-p25')]:
  with fitz.open(src/f'PU 3 {book}.pdf') as pdf:
   pix=pdf[idx].get_pixmap(matrix=fitz.Matrix(.40,.40),alpha=False)
   pic=Image.frombytes('RGB',(pix.width,pix.height),pix.samples)
   pic.thumbnail((150,189))
   pic.save(thumbs/f'pu3-u2-p24-{label}.webp',quality=85,method=6)
if __name__=='__main__':
 import sys
 draw()
 if '--article-only' not in sys.argv:
  draw_thumbs()
