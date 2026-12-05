# Runs inside Blender's python on the PC (threaded). Resumable. Writes raw art + BiRefNet mask per unit.
import json, os, time, threading, urllib.request, traceback, sys
sys.path.insert(0, r"C:\stream village\_staging\knight")
import cf_lib as cf
B = r"C:\stream village\_staging\batch"; RAW = B + r"\raw"; os.makedirs(RAW, exist_ok=True)
LOG = B + r"\log.txt"
def log(s):
    open(LOG, "a").write(time.strftime("%H:%M:%S ") + s + "\n")
NEG = "halo, aura, circle behind character, background shape, vignette frame, round frame, smoke cloud, monochrome, line art, sketch, multiple characters, text, watermark, signature, cropped, out of frame, deformed, extra limbs, blurry, photo, realistic, 3d render, mannequin, low quality, frame, border"
STYLE = ", full body, single character, centered, game character concept art, JRPG anime style, Brave Frontier style, clean bold outlines, cel shading, vibrant saturated colors, simple plain dark background, full body centered with a wide empty margin around all edges, small in frame, nothing touching the border"
def wf(job, pose_name):
    p = job["desc"] + STYLE + (", standing, three-quarter view facing right" if job["fam"] == "hum" else "")
    w = {"1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": "sd_xl_base_1.0.safetensors"}},
         "2": {"class_type": "CLIPTextEncode", "inputs": {"text": p, "clip": ["1", 1]}},
         "3": {"class_type": "CLIPTextEncode", "inputs": {"text": NEG, "clip": ["1", 1]}},
         "7": {"class_type": "EmptyLatentImage", "inputs": {"width": 1024, "height": 1024, "batch_size": 1}}}
    pos, neg = ["2", 0], ["3", 0]
    if job["fam"] == "hum":
        w["4"] = {"class_type": "ControlNetLoader", "inputs": {"control_net_name": "xinsir_openpose_sdxl.safetensors"}}
        w["5"] = {"class_type": "LoadImage", "inputs": {"image": pose_name}}
        w["6"] = {"class_type": "ControlNetApplyAdvanced", "inputs": {"positive": pos, "negative": neg, "control_net": ["4", 0], "image": ["5", 0], "strength": 0.9, "start_percent": 0.0, "end_percent": 0.85, "vae": ["1", 2]}}
        pos, neg = ["6", 0], ["6", 1]
    w["8"] = {"class_type": "KSampler", "inputs": {"model": ["1", 0], "positive": pos, "negative": neg, "latent_image": ["7", 0], "seed": job["seed"], "steps": 28, "cfg": 6.5, "sampler_name": "dpmpp_2m", "scheduler": "karras", "denoise": 1.0}}
    w["9"] = {"class_type": "VAEDecode", "inputs": {"samples": ["8", 0], "vae": ["1", 2]}}
    w["10"] = {"class_type": "SaveImage", "inputs": {"images": ["9", 0], "filename_prefix": "batch/" + job["name"]}}
    w["11"] = {"class_type": "LoadBackgroundRemovalModel", "inputs": {"bg_removal_name": "birefnet.safetensors"}}
    w["12"] = {"class_type": "RemoveBackground", "inputs": {"bg_removal_model": ["11", 0], "image": ["9", 0]}}
    w["13"] = {"class_type": "MaskToImage", "inputs": {"mask": ["12", 0]}}
    w["14"] = {"class_type": "SaveImage", "inputs": {"images": ["13", 0], "filename_prefix": "batch/" + job["name"] + "_mask"}}
    return w
def worker(jobs, pose_name):
    cf.upload(r"C:\stream village\_staging\knight\hi\openpose_hero_small.png", pose_name)
    for j in jobs:
        tag = f'{j["name"]}_s{j["seed"]}'
        if os.path.exists(f'{RAW}\\{j["name"]}_mask.png'): continue
        try:
            t = time.time(); h = cf.run(wf(j, pose_name), wait=900)
            if "outputs" not in h: log(f'FAIL {tag} {str(h)[:300]}'); continue
            for nid, suf in (("10", ""), ("14", "_mask")):
                im = h["outputs"][nid]["images"][0]
                cf.fetch(im["filename"], im.get("subfolder", ""), im.get("type", "output"), f'{RAW}\\{j["name"]}{suf}.png')
            log(f'OK {tag} {time.time()-t:.0f}s')
        except Exception as e:
            log(f'ERR {tag} {e} {traceback.format_exc()[-300:]}')
    log("BATCH DONE")
def start(path):
    jobs = json.load(open(path)); log(f"start {len(jobs)} jobs")
    th = threading.Thread(target=worker, args=(jobs, "hero_pose_small.png"), daemon=True); th.start(); return th
