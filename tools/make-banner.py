"""Fa el bàner de Google TV (320x180) a partir de l'art del joc."""
from PIL import Image, ImageDraw, ImageFont

W, H = 320, 180
bg = Image.new('RGB', (W, H))
d = ImageDraw.Draw(bg)
for y in range(H):
    t = y / (H - 1)
    d.line([(0, y), (W, y)], fill=(6 + int(9 * t), 42 + int(49 * t), 74 + int(73 * t)))

pop = Image.open('art/pop-cheer.webp').convert('RGBA')
side = 132
pop = pop.resize((side, side), Image.LANCZOS)
bg.paste(pop, (8, H - side - 4), pop)

font_big = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 46)
font_small = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 16)
d.text((150, 32), 'PopToy', font=font_big, fill=(255, 210, 31), stroke_width=3, stroke_fill=(10, 51, 88))
d.text((154, 92), 'Minijocs amb en Pop', font=font_small, fill=(207, 232, 255))
d.text((154, 116), 'Casal Esports Magics', font=font_small, fill=(160, 200, 235))

bg.save('android/app/src/main/res/drawable-nodpi/tv_banner.png', 'PNG')
print('tv_banner.png', bg.size)
