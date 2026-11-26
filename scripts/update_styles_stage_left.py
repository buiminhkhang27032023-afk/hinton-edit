path = r'E:\HintonEdit\renderer\src\app\styles.css'
with open(path, 'r', encoding='utf-8') as f:
    text = f.read()

# 1. Update ebody
old_ebody = '.ebody { display: grid; grid-template-columns: 270px 1fr 340px; min-height: 0; }'
new_ebody = '''.ebody { display: grid; grid-template-columns: 270px 1fr 340px; min-height: 0; transition: grid-template-columns 0.2s ease; }
.ebody.left-collapsed { grid-template-columns: 0px 1fr 340px; }
.ebody.left-collapsed .left { display: none; }'''

# 2. Update stage
old_stage = '.stage { position: relative; min-height: 0; display: grid; place-items: center; padding: 6px 12px; overflow: hidden; }'
new_stage = '''.stage { position: relative; min-height: 0; display: grid; place-items: center; padding: 6px 12px; overflow: hidden; transition: all 0.2s ease; }
.stage.stage-left { place-items: center start; padding-left: 36px; }'''

def replace_chunk(t, o, n):
    if o in t:
        return t.replace(o, n)
    o_crlf = o.replace('\n', '\r\n')
    n_crlf = n.replace('\n', '\r\n')
    if o_crlf in t:
        return t.replace(o_crlf, n_crlf)
    print("Warning: chunk not found:", o[:40])
    return t

text = replace_chunk(text, old_ebody, new_ebody)
text = replace_chunk(text, old_stage, new_stage)

with open(path, 'w', encoding='utf-8', newline='') as f:
    f.write(text)

print("Updated styles.css for stage-left and left-collapsed!")
