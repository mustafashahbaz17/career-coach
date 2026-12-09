# Builds the capybara profile pictures (avatars) as SVG, in the same style as Bara (docs/mascot/bara_drawing.py):
# same head shape, same fur and jacket colours. Each avatar = a round badge showing head + shoulders.
# Run:  python3 docs/mascot/capy_avatars.py
# 21 capybaras: 13 boys and 8 girls (girls have lashes and hair or a hijab/dupatta).
# Writes: src/components/avatars/capyAvatars.ts (used by the site) and docs/mascot/avatars-sheet.svg (preview).
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
FUR="#B57E4B"; FUR_D="#94623A"; FUR_L="#C99560"; INK="#2E1F14"
GREEN="#0F6E5A"; GREEN_D="#0B5847"; ORANGE="#FF8A1F"; ORANGE_D="#E06A00"; LEAF="#3DDC97"
SHIRT="#F4F7F5"

# ---------- shared parts ----------
BLUSH="#FF8F86"
def ears():
    return (f'<ellipse cx="68" cy="60" rx="12" ry="11" fill="{FUR_D}"/><ellipse cx="172" cy="60" rx="12" ry="11" fill="{FUR_D}"/>'
            '<ellipse cx="68" cy="61" rx="6" ry="5.5" fill="#D9937A"/><ellipse cx="172" cy="61" rx="6" ry="5.5" fill="#D9937A"/>')

def eyes(mode):
    L,R,Y=90,150,88
    if mode=="calm":   # big round shiny eyes
        return (f'<g fill="{INK}"><ellipse cx="{L}" cy="{Y}" rx="7.5" ry="8.5"/><ellipse cx="{R}" cy="{Y}" rx="7.5" ry="8.5"/></g>'
                f'<g fill="#fff"><circle cx="{L+2.6}" cy="{Y-3}" r="2.8"/><circle cx="{R+2.6}" cy="{Y-3}" r="2.8"/>'
                f'<circle cx="{L-2.6}" cy="{Y+3.4}" r="1.3"/><circle cx="{R-2.6}" cy="{Y+3.4}" r="1.3"/></g>')
    if mode=="happy":
        return f'<path d="M{L-8} {Y+3} q8 -10 16 0 M{R-8} {Y+3} q8 -10 16 0" stroke="{INK}" stroke-width="3.6" fill="none" stroke-linecap="round"/>'
    if mode=="closed":
        return f'<path d="M{L-8} {Y} q8 6 16 0 M{R-8} {Y} q8 6 16 0" stroke="{INK}" stroke-width="3.4" fill="none" stroke-linecap="round"/>'
    if mode=="tired":  # sleepy half-shut eyes with little bags
        return (f'<g fill="{INK}"><ellipse cx="{L}" cy="{Y+2}" rx="7.5" ry="4.5"/><ellipse cx="{R}" cy="{Y+2}" rx="7.5" ry="4.5"/></g>'
                f'<path d="M{L-9} {Y-1} h18 M{R-9} {Y-1} h18" stroke="{FUR}" stroke-width="5" stroke-linecap="round"/>'
                f'<circle cx="{L+2.5}" cy="{Y+1.5}" r="1.4" fill="#fff"/><circle cx="{R+2.5}" cy="{Y+1.5}" r="1.4" fill="#fff"/>'
                f'<path d="M{L-7} {Y+10} q7 4 14 0 M{R-7} {Y+10} q7 4 14 0" stroke="#7A5233" stroke-width="2.2" fill="none" stroke-linecap="round" opacity=".6"/>')
    if mode=="wink":
        return (f'<ellipse cx="{L}" cy="{Y}" rx="7.5" ry="8.5" fill="{INK}"/><circle cx="{L+2.6}" cy="{Y-3}" r="2.8" fill="#fff"/><circle cx="{L-2.6}" cy="{Y+3.4}" r="1.3" fill="#fff"/>'
                f'<path d="M{R-8} {Y+3} q8 -10 16 0" stroke="{INK}" stroke-width="3.6" fill="none" stroke-linecap="round"/>')

def head(eye="calm", blush=True, smile=False, lashes=False, ears_on=True):
    mouth = ('M110 131 q5 8 10 0 q5 8 10 0' if smile else 'M112 132 q4 5 8 0 q4 5 8 0')
    return ((ears() if ears_on else '')
        + f'<path d="M56 102 q0 -48 42 -48 h44 q42 0 42 48 v16 q0 48 -64 48 q-64 0 -64 -48z" fill="{FUR}"/>'
        + f'<path d="M76 70 q8 -10 24 -10 h40 q16 0 24 10" stroke="{FUR_L}" stroke-width="7" fill="none" stroke-linecap="round" opacity=".6"/>'
        + f'<path d="M82 118 q0 -16 20 -16 h36 q20 0 20 16 v8 q0 28 -38 28 q-38 0 -38 -28z" fill="{FUR_D}"/>'
        + '<path d="M106 110 h28 q6 0 4 6 q-4 8 -18 8 q-14 0 -18 -8 q-2 -6 4 -6z" fill="#4A2F1C"/>'
        + '<ellipse cx="114" cy="112" rx="3" ry="1.6" fill="#fff" opacity=".35"/>'
        + f'<path d="M120 123 v7 {mouth}" stroke="{INK}" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
        + eyes(eye) + (LASHES if lashes else '')
        + (f'<ellipse cx="70" cy="110" rx="10" ry="6.5" fill="{BLUSH}" opacity=".55"/><ellipse cx="170" cy="110" rx="10" ry="6.5" fill="{BLUSH}" opacity=".55"/>' if blush else ''))

def orange(x,y,r=15,rot=0,gid="o"):
    return (f'<g transform="translate({x} {y}) rotate({rot})"><circle r="{r}" fill="{ORANGE}"/><circle r="{r}" fill="url(#{gid})"/>'
            f'<ellipse cx="{-r*.35:.2f}" cy="{-r*.4:.2f}" rx="{r*.28:.2f}" ry="{r*.18:.2f}" fill="#fff" opacity=".55"/>'
            f'<path d="M0 {-r} q1 -5 -1 -8" stroke="#5B3A1A" stroke-width="2.2" fill="none" stroke-linecap="round"/>'
            f'<path d="M1 {-r-6} q9 -8 16 -2 q-8 7 -16 2z" fill="{LEAF}"/></g>')

# Torso (shoulders), drawn under the head. top = jacket/top colour.
TORSO = 'M22 240 C22 188 52 160 92 150 L120 180 L148 150 C188 160 218 188 218 240 Z'
def torso(top, shade=None):
    s = f'<path d="{TORSO}" fill="{top}"/>'
    if shade: s += f'<path d="M22 240 C22 200 40 176 66 162 C54 186 50 210 52 240 Z M218 240 C218 200 200 176 174 162 C186 186 190 210 188 240 Z" fill="{shade}" opacity=".35"/>'
    return s
def v_shirt(fill=SHIRT): return f'<path d="M92 150 L120 182 L148 150 Q120 143 92 150 Z" fill="{fill}"/>'
def lapels(c): return f'<path d="M92 150 L106 206 L120 182 Z M148 150 L134 206 L120 182 Z" fill="{c}"/>'
def tie(c, knot=None):
    return (f'<path d="M113 176 h14 l-3 8 l6 34 l-10 10 l-10 -10 l6 -34 z" fill="{c}"/>'
            f'<path d="M113 176 h14 l-3 8 h-8 z" fill="{knot or c}"/>')
def lanyard(badge_inner=None):
    inner = badge_inner or f'<rect x="114" y="200" width="12" height="3" rx="1.5" fill="{GREEN}"/><rect x="114" y="206" width="8" height="2.5" rx="1.2" fill="#B9C7C0"/>'
    return (f'<path d="M104 152 l16 40 l16 -40" stroke="{ORANGE}" stroke-width="3.5" fill="none" stroke-linejoin="round"/>'
            f'<rect x="109" y="192" width="22" height="26" rx="3.5" fill="#fff" stroke="#DCE6E1"/>{inner}')
def glasses(shape="round", c="#2A2A2A"):
    if shape=="round":
        lens = '<circle cx="90" cy="88" r="15"/><circle cx="150" cy="88" r="15"/>'
    else:
        lens = '<rect x="73" y="76" width="34" height="24" rx="8"/><rect x="133" y="76" width="34" height="24" rx="8"/>'
    return (f'<g fill="#fff" fill-opacity=".18" stroke="{c}" stroke-width="3.2">{lens}</g>'
            f'<path d="M105 87 q15 -6 30 0 M75 86 L58 80 M165 86 L182 80" stroke="{c}" stroke-width="3.2" fill="none" stroke-linecap="round"/>')
def paw(x,y,sleeve):
    return f'<path d="M{x-26} {y+60} L{x} {y+8}" stroke="{sleeve}" stroke-width="22" stroke-linecap="round"/><circle cx="{x}" cy="{y}" r="11" fill="{FUR_D}"/>'

# ---------- the avatars ----------
# key: stored on the account; name: shown in the picker; track: the career_tracks key it suits (or None)
A = []
def add(key, name, track, bg, art): A.append({"key":key, "name":name, "track":track, "bg":bg, "art":art})

add("bara", "Bara", None, "#E9E3D6",
    torso(GREEN, GREEN_D) + v_shirt() + lapels(GREEN_D) + lanyard() + head("calm") + orange(120,40))

add("consultant", "The consultant", "consulting", "#DCE3EA",
    torso("#2C3A4F", "#1E293B") + v_shirt() + lapels("#1E293B") + tie("#FF8A1F", ORANGE_D)
    + head("calm") + glasses("round"))

add("brand", "The brand manager", "marketing", "#F6DCC4",
    torso("#E0A43A", "#B9822A") + '<path d="M96 146 q24 14 48 0 v14 q-24 12 -48 0z" fill="#C98E2E"/>'
    + head("wink", smile=True)
    + '<g transform="rotate(14 90 182)"><rect x="88" y="172" width="12" height="20" rx="3" fill="#3A4534"/><path d="M90 174 L54 158 V206 L90 190 Z" fill="#FF8A1F"/><ellipse cx="54" cy="182" rx="7" ry="24" fill="#FFB266"/><path d="M76 170 v26" stroke="#E06A00" stroke-width="2"/></g>'
    + '<circle cx="98" cy="196" r="10" fill="#94623A"/>')

add("banker", "The banker", "finance", "#D9DCC9",
    torso("#3B3F46", "#23262B") + v_shirt() + lapels("#23262B") + tie("#7A1F2B", "#5E1620")
    + '<path d="M152 194 l5 -9 l4 6 l4 -7 l4 10 z" fill="#FF8A1F"/><path d="M150 194 h22" stroke="#23262B" stroke-width="2.5" stroke-linecap="round"/>'
    + head("calm") + '<path d="M92 58 q28 -12 56 0" stroke="#7A5233" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>')

add("developer", "The developer", "tech", "#D6DED6",
    torso("#5B6470", "#3F4650") + '<path d="M86 150 q34 30 68 0 v8 q-34 30 -68 0z" fill="#48505B"/>'
    + '<path d="M108 168 v26 M132 168 v26" stroke="#E9E3D6" stroke-width="3" stroke-linecap="round"/><circle cx="108" cy="196" r="3" fill="#E9E3D6"/><circle cx="132" cy="196" r="3" fill="#E9E3D6"/>'
    + head("calm")
    + '<path d="M54 104 C48 24 192 24 186 104" stroke="#2A2A2A" stroke-width="10" fill="none" stroke-linecap="round"/>'
    + '<rect x="40" y="84" width="24" height="40" rx="10" fill="#2A2A2A"/><rect x="176" y="84" width="24" height="40" rx="10" fill="#2A2A2A"/>'
    + '<rect x="56" y="90" width="8" height="28" rx="4" fill="#FF8A1F"/><rect x="176" y="90" width="8" height="28" rx="4" fill="#FF8A1F"/>')

add("operations", "Operations", "operations", "#F1E3C4",
    torso("#FF8A1F", "#E06A00") + v_shirt("#5B6470")
    + '<path d="M40 206 h50 M150 206 h50" stroke="#F4F7F5" stroke-width="7" opacity=".9"/><path d="M40 206 h50 M150 206 h50" stroke="#C2C2B0" stroke-width="2"/>'
    + head("calm")
    + '<path d="M62 72 C62 18 178 18 178 72 Z" fill="#F7C531"/><path d="M120 22 v48" stroke="#E0AC1C" stroke-width="8" stroke-linecap="round"/>'
    + '<path d="M50 70 h140 a6 6 0 0 1 0 12 h-140 a6 6 0 0 1 0 -12z" fill="#E0AC1C"/>')

add("people", "People and HR", "people", "#F3DAD3",
    torso("#D98B73", "#B86E58") + v_shirt()
    + lanyard('<path d="M120 212 c-7 -5 -9 -9 -6 -12 c2 -2 5 -1 6 1 c1 -2 4 -3 6 -1 c3 3 1 7 -6 12z" fill="#FF8A1F"/>')
    + head("happy", smile=True))

add("policy", "Policy and development", "policy", "#DCE5DD",
    torso(SHIRT) + '<path d="M22 240 C22 188 52 160 94 152 L108 236 Z M218 240 C218 188 188 160 146 152 L132 236 Z" fill="#3A4534"/>'
    + '<path d="M100 150 h40 v12 q-20 6 -40 0z" fill="#E4E9E6"/><path d="M120 160 v60" stroke="#C9D3CE" stroke-width="2"/>'
    + '<circle cx="120" cy="172" r="2.2" fill="#B9C7C0"/><circle cx="120" cy="186" r="2.2" fill="#B9C7C0"/>'
    + '<circle cx="80" cy="206" r="2.4" fill="#2A3226"/><circle cx="160" cy="206" r="2.4" fill="#2A3226"/>'
    + '<g transform="translate(66 178)"><rect width="18" height="12" fill="#0B6B3A"/><rect width="5" height="12" fill="#fff"/><circle cx="12" cy="6" r="3.2" fill="#fff"/><circle cx="13.2" cy="5.2" r="2.7" fill="#0B6B3A"/></g>'
    + head("calm"))

add("creative", "The creative", "creative", "#E6DCEB",
    torso(SHIRT) + f'<clipPath id="t"><path d="{TORSO}"/></clipPath><g clip-path="url(#t)">' + ''.join(f'<path d="M22 {y} H218" stroke="#3A4534" stroke-width="7"/>' for y in (176,196,216,236)) + '</g>'
    + head("calm")
    + '<g transform="translate(168 62) rotate(-30)"><rect x="-4" y="-26" width="8" height="40" fill="#F7C531"/><path d="M-4 14 L0 24 L4 14z" fill="#E9C9A0"/><path d="M-1.4 20 L0 24 L1.4 20z" fill="#2A2A2A"/><rect x="-4" y="-30" width="8" height="5" fill="#FF9A6B"/></g>'
    + '<ellipse cx="104" cy="54" rx="50" ry="16" fill="#3A4534" transform="rotate(-10 104 54)"/><circle cx="102" cy="37" r="4" fill="#3A4534"/>')

add("graduate", "The graduate", None, "#E9E3D6",
    torso("#2A2A2A", "#111") + v_shirt() + '<path d="M92 150 L100 240 H82 L74 156 Z M148 150 L140 240 H158 L166 156 Z" fill="#FF8A1F"/>'
    + head("happy", smile=True)
    + '<path d="M78 62 h84 v-10 q-42 -10 -84 0z" fill="#2A2A2A"/><path d="M120 18 L198 40 L120 62 L42 40 Z" fill="#2A2A2A"/>'
    + '<path d="M120 40 L182 50 L184 80" stroke="#FF8A1F" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="120" cy="40" r="4" fill="#FF8A1F"/>'
    + '<path d="M179 78 h10 l-2 14 h-6 z" fill="#FF8A1F"/>')

add("chai", "Chai break", None, "#EFDCC6",
    torso("#E9DCC4", "#CDBB9B") + '<path d="M22 204 H218 M22 214 H218" stroke="#FF8A1F" stroke-width="4" opacity=".8"/>'
    + '<path d="M90 150 q30 18 60 0 v10 q-30 16 -60 0z" fill="#D8C8AA"/>'
    + head("closed", smile=True)
    + paw(152,198,"#E9DCC4")
    + '<g transform="translate(150 166)"><path d="M0 0 h32 l-4 30 q-12 6 -24 0z" fill="#F4F7F5" stroke="#DCE6E1" stroke-width="1.5"/><ellipse cx="16" cy="2" rx="15" ry="3.5" fill="#C98E5A"/>'
      '<path d="M31 8 q10 2 7 11 q-2 5 -9 4" stroke="#DCE6E1" stroke-width="3.5" fill="none"/>'
      '<path d="M8 -6 q-5 -8 0 -16 q5 -8 0 -16 M22 -8 q-5 -7 0 -14" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".9"/></g>')

add("deadline", "Deadline mode", None, "#DDE1E6",
    torso("#6E7781", "#4E5660") + '<path d="M80 152 q40 40 80 0 l4 10 q-44 40 -88 0z" fill="#5E6670"/>'
    + head("tired", blush=False)
    + '<path d="M104 54 q6 -12 10 0 M118 52 q6 -14 10 0 M132 54 q5 -10 8 0" stroke="#94623A" stroke-width="3.5" fill="none" stroke-linecap="round"/>'
    + '<g transform="translate(122 66) rotate(6)"><rect x="-19" y="-12" width="38" height="22" rx="2" fill="#FFE27A"/><rect x="-19" y="-12" width="38" height="5" fill="#F7C531"/>'
      '<text x="0" y="6.5" text-anchor="middle" font-family="Atkinson Hyperlegible,Arial,sans-serif" font-size="9" font-weight="700" fill="#2A2A2A">11:59</text></g>'
    + '<path d="M184 96 q5 9 0 13 q-5 -4 0 -13z" fill="#7FD4FF"/>')

# ---------- the girls ----------
LASHES = (f'<path d="M83 82 l-6 -5 M82 88 l-8 -1 M157 82 l6 -5 M158 88 l8 -1" stroke="{INK}" stroke-width="2.6" stroke-linecap="round"/>')
HAIR="#3B2416"; HAIR_K="#241812"; HAIR_A="#6B3A1F"
FACE_HOLE = 'M64 112 a56 54 0 1 0 112 0 a56 54 0 1 0 -112 0 Z'
def hijab(c, shade):
    outer = 'M120 30 C52 30 34 88 38 140 C42 186 74 206 120 208 C166 206 198 186 202 140 C206 88 188 30 120 30 Z'
    return (f'<path d="{outer} {FACE_HOLE}" fill="{c}" fill-rule="evenodd"/>'
            f'<path d="M62 74 q58 -46 116 0" stroke="{shade}" stroke-width="4" fill="none" opacity=".5" stroke-linecap="round"/>'
            f'<path d="M84 168 q36 18 72 0" stroke="{shade}" stroke-width="4" fill="none" opacity=".5" stroke-linecap="round"/>'
            '<circle cx="172" cy="150" r="4" fill="#F7C531"/>')
def long_hair(c):   # behind the head, down to the shoulders
    return f'<path d="M46 106 q0 -60 74 -60 q74 0 74 60 v88 q0 12 -14 12 h-18 v-72 h-84 v72 h-18 q-14 0 -14 -12z" fill="{c}"/>'
def fringe(c):      # over the top of the head
    return f'<path d="M58 90 q4 -42 62 -42 q58 0 62 42 q-22 -16 -62 -16 q-40 0 -62 16z" fill="{c}"/>'
def side_part(c):
    return f'<path d="M58 80 q2 -34 62 -34 q60 0 62 34 q-10 -16 -40 -18 q-20 10 -84 18z" fill="{c}"/>'
def earrings(c="#F7C531"):
    return f'<circle cx="57" cy="128" r="4.5" fill="{c}"/><circle cx="183" cy="128" r="4.5" fill="{c}"/>'
def girl(key, name, track, bg, under, over, eye="calm", smile=False):
    add(key, name, track, bg, under + head(eye, smile=smile, lashes=eye in ("calm","wink"), ears_on=False) + over)

girl("strategist", "The strategist", "consulting", "#E6DDE6",
     torso("#2C3A4F", "#1E293B") + v_shirt() + lapels("#1E293B"),
     hijab("#8C5A6B", "#6E4555"))

girl("marketer", "The marketer", "marketing", "#F8DCCB",
     torso("#E8735A", "#C65B44") + '<path d="M96 146 q24 14 48 0 v12 q-24 12 -48 0z" fill="#C65B44"/>' + long_hair(HAIR),
     side_part(HAIR) + '<path d="M62 70 q58 -46 116 0" stroke="#FF8A1F" stroke-width="7" fill="none" stroke-linecap="round"/>', smile=True)

girl("financelead", "The finance lead", "finance", "#DCE0EA",
     torso("#26344A", "#18222F") + v_shirt() + lapels("#18222F")
     + '<path d="M100 156 q20 18 40 0" stroke="#F7C531" stroke-width="2" fill="none"/><circle cx="120" cy="166" r="3.5" fill="#F7C531"/>',
     fringe(HAIR_K) + f'<circle cx="120" cy="38" r="20" fill="{HAIR_K}"/><path d="M104 46 q16 8 32 0" stroke="#FF8A1F" stroke-width="4" fill="none" stroke-linecap="round"/>' + earrings())

girl("engineer", "The engineer", "tech", "#D9E2DE",
     torso("#5B6470", "#3F4650") + '<path d="M86 150 q34 30 68 0 v8 q-34 30 -68 0z" fill="#48505B"/>'
     + '<rect x="146" y="186" width="34" height="22" rx="3" fill="#D6DED6"/><circle cx="163" cy="197" r="5" fill="#FF8A1F"/>'
     + f'<path d="M176 60 q34 6 26 52 q-4 30 -16 50 q4 -40 -6 -66 z" fill="{HAIR_A}"/>',
     fringe(HAIR_A) + '<circle cx="178" cy="60" r="8" fill="#FF8A1F"/>' + glasses("rect", "#2A2A2A"))

girl("researcher", "The researcher", "data", "#E3E6D2",
     torso("#F0E6D2", "#D8CBB0") + '<path d="M100 150 h40 v10 q-20 6 -40 0z" fill="#E0D2B4"/>'
     + '<g transform="translate(150 186)"><rect width="30" height="26" rx="4" fill="#fff" stroke="#DCE6E1"/><rect x="5" y="14" width="5" height="8" fill="#0F6E5A"/><rect x="12.5" y="9" width="5" height="13" fill="#0F6E5A"/><rect x="20" y="4" width="5" height="18" fill="#FF8A1F"/></g>',
     f'<path d="M70 78 q50 -40 100 0" stroke="{HAIR}" stroke-width="10" fill="none" stroke-linecap="round"/>'
     + '<path d="M120 26 C50 26 30 90 36 150 C40 190 30 214 30 240 H56 C58 200 62 150 66 118 C70 70 92 52 120 52 C148 52 170 70 174 118 C178 150 182 200 184 240 H210 C210 214 200 190 204 150 C210 90 190 26 120 26 Z" fill="#7FBFA8"/>' + ''.join(f'<circle cx="{x}" cy="{y}" r="2.2" fill="#fff" opacity=".7"/>' for x,y in [(48,120),(52,170),(44,214),(192,120),(188,170),(196,214),(80,40),(120,34),(160,40)]) + ''
     + '<path d="M36 150 C40 190 30 214 30 240 M204 150 C210 190 210 214 210 240" stroke="#0F6E5A" stroke-width="5" fill="none"/>'
     + glasses("round"))

girl("sitelead", "Site lead", "operations", "#F1E3C4",
     torso("#FF8A1F", "#E06A00") + v_shirt("#5B6470")
     + '<path d="M40 206 h50 M150 206 h50" stroke="#F4F7F5" stroke-width="7" opacity=".9"/>'
     + ''.join(f'<ellipse cx="{176+i}" cy="{118+i*16}" rx="9" ry="10" fill="{HAIR}"/>' for i in range(5)) + '<circle cx="180" cy="196" r="5" fill="#FF8A1F"/>',
     fringe(HAIR)
     + '<path d="M62 72 C62 18 178 18 178 72 Z" fill="#F7C531"/><path d="M120 22 v48" stroke="#E0AC1C" stroke-width="8" stroke-linecap="round"/>'
     + '<path d="M50 70 h140 a6 6 0 0 1 0 12 h-140 a6 6 0 0 1 0 -12z" fill="#E0AC1C"/>')

girl("founder", "The founder", "founder", "#F6E7B8",
     torso("#C2562B", "#9E4220") + '<path d="M92 150 L104 240 H136 L148 150 Q120 158 92 150 Z" fill="#2E3138"/>',
     ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{HAIR_K}"/>' for x,y,r in [(62,52,16),(50,66,12),(76,40,12),(178,52,16),(190,66,12),(164,40,12)])
     + fringe(HAIR_K) + earrings("#FF8A1F")
     + '<g transform="translate(120 30)"><path d="M-14 0 a14 14 0 1 1 28 0 c0 7 -5 10 -6 16 h-16 c-1 -6 -6 -9 -6 -16z" fill="#FFD66B" stroke="#E0AC1C" stroke-width="2"/>'
       '<rect x="-7" y="17" width="14" height="8" rx="2" fill="#9AA3AD"/><path d="M-26 -8 l-7 -4 M26 -8 l7 -4" stroke="#E0AC1C" stroke-width="3" stroke-linecap="round"/></g>', smile=True)

girl("designer", "The designer", "creative", "#E6DCEB",
     torso("#3A4534", "#2A3226") + '<path d="M92 150 L120 182 L148 150 Q120 143 92 150 Z" fill="#F3D9C9"/>'
     + '<path d="M50 102 q0 -56 70 -56 q70 0 70 56 v44 q0 10 -10 10 h-14 v-54 h-92 v54 h-14 q-10 0 -10 -10z" fill="#6B3A1F"/>'
     + '<circle cx="70" cy="200" r="5" fill="#FF8A1F"/><circle cx="82" cy="210" r="3.5" fill="#F7C531"/><circle cx="62" cy="214" r="3" fill="#8FC9B4"/>',
     '<path d="M58 90 q4 -42 62 -42 q58 0 62 42 l-8 4 l-6 -10 l-8 8 l-6 -10 l-8 8 l-6 -10 l-8 8 l-6 -10 l-8 8 l-6 -10 l-8 8 l-6 -10 l-8 8 l-6 -10 l-8 8 l-6 -10 z" fill="#6B3A1F"/>'
     + ''.join(f'<circle cx="{164+dx}" cy="{60+dy}" r="6" fill="#FFF3EA"/>' for dx,dy in [(0,-7),(7,-2),(4,6),(-4,6),(-7,-2)]) + '<circle cx="164" cy="60" r="4" fill="#FF8A1F"/>', eye="wink", smile=True)

add("mentor", "The mentor", None, "#F3E1CF",
    torso("#F4EEE2", "#DCCFB8") + '<path d="M100 150 h40 v12 q-20 6 -40 0z" fill="#E6DCC8"/><path d="M120 160 v60" stroke="#D2C4AA" stroke-width="2"/>'
    + '<circle cx="120" cy="174" r="2.4" fill="#C9A227"/><circle cx="120" cy="188" r="2.4" fill="#C9A227"/>'
    + '<path d="M22 240 C24 196 44 168 80 156 L66 240 Z" fill="#8A3B2E" opacity=".9"/>'
    + head("calm", smile=True, ears_on=False)
    + '<path d="M50 86 C42 38 78 16 120 16 C162 16 198 38 190 86 C172 72 146 66 120 74 C94 66 68 72 50 86 Z" fill="#B23A48"/>'
    + '<path d="M56 66 q64 -34 128 0 M64 48 q56 -26 112 0" stroke="#D45D6A" stroke-width="5" fill="none" stroke-linecap="round"/>'
    + '<path d="M120 74 L92 22 M120 74 L148 22" stroke="#8E2B37" stroke-width="5" fill="none" stroke-linecap="round"/>'
    + '<circle cx="120" cy="58" r="6" fill="#F7C531"/><circle cx="120" cy="58" r="2.5" fill="#FF8A1F"/>')

ORDER = ["bara","strategist","consultant","marketer","brand","financelead","banker","engineer","developer","researcher",
         "operations","sitelead","people","policy","mentor","founder","designer","creative","graduate","chai","deadline"]
A.sort(key=lambda a: ORDER.index(a["key"]))

assert len(A)==21 and len({a["key"] for a in A})==21

VB = "10 8 220 220"   # a square around head + shoulders
def svg_for(a, gid):
    art = a["art"].replace('url(#o)', f'url(#{gid})').replace('id="t"', f'id="{gid}-t"').replace('url(#t)', f'url(#{gid}-t)')
    return (f'<defs><radialGradient id="{gid}" cx=".35" cy=".3" r=".8"><stop offset=".55" stop-color="{ORANGE}" stop-opacity="0"/>'
            f'<stop offset="1" stop-color="{ORANGE_D}" stop-opacity=".55"/></radialGradient>'
            f'<clipPath id="{gid}-c"><circle cx="120" cy="118" r="110"/></clipPath></defs>'
            f'<g clip-path="url(#{gid}-c)"><rect x="10" y="8" width="220" height="220" fill="{a["bg"]}"/>{art}</g>')

# ---------- site file ----------
items = [{"key":a["key"], "name":a["name"], "track":a["track"], "svg":svg_for(a, f'capy-{a["key"]}-o')} for a in A]
ts = ("// The 15 capybara profile pictures. GENERATED by docs/mascot/capy_avatars.py (same shapes and colours as Bara).\n"
      "// Fixed, trusted strings (no user input), inserted as SVG markup. Edit the script, not this file.\n"
      "// `track` = the career_tracks key the avatar suits (null = fits anyone).\n"
      "export type CapyAvatarDef = { key: string; name: string; track: string | null; svg: string }\n"
      f"export const AVATAR_VIEWBOX = '{VB}'\n"
      "export const DEFAULT_AVATAR = 'bara'\n"
      "export const CAPY_AVATARS: CapyAvatarDef[] = " + json.dumps(items, indent=1, ensure_ascii=False) + "\n")
out = ROOT/'src/components/avatars'; out.mkdir(parents=True, exist_ok=True)
(out/'capyAvatars.ts').write_text(ts)

# ---------- preview sheet ----------
cols=5; cell=220
cells=''.join(
    f'<g transform="translate({(i%cols)*cell+10} {(i//cols)*(cell+40)+10})"><svg width="200" height="200" viewBox="{VB}">{svg_for(a, f"s{i}")}</svg>'
    f'<text x="100" y="226" text-anchor="middle" font-family="Atkinson Hyperlegible,Arial,sans-serif" font-size="15" font-weight="700" fill="#2A2A2A">{a["name"]}</text></g>'
    for i,a in enumerate(A))
W=cols*cell; H=((len(A)+cols-1)//cols)*(cell+40)
(ROOT/'docs/mascot/avatars-sheet.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><rect width="{W}" height="{H}" fill="#F1EBDF"/>{cells}</svg>')
print("ok", len(A))
