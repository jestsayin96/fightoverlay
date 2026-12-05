import os, time, json, sys
sys.path.insert(0, '/home/claude/puppet_rig')
import batch_build as bb
while not os.path.exists('/tmp/kn/STOP'):
    try: bb.main()
    except Exception as e: print('loop err', e, flush=True)
    man = json.load(open(bb.MAN)) if os.path.exists(bb.MAN) else {}
    if os.path.exists('/tmp/kn/ALLDONE'): break
    time.sleep(20)
print('LOOP DONE', flush=True)
