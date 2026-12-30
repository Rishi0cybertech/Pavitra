"""
DRISHTI — Local Bilingual (English / Hindi) Cybersecurity Mentor AI for Pavitra & Zoloto.
Provides concise step-by-step guidance explaining Why, Technique, Impact, and Next Action
based on the user's selected role (Red / Blue / Normal) and active Zoloto domain.
"""

from .zoloto_engine import DOMAIN_MAP


def get_step_guidance(role: str, domain_id: str, domain_state: dict, lang: str = "en") -> dict:
    """Return structured step-by-step guidance for the current role, domain, and state."""
    d = DOMAIN_MAP.get(domain_id) or DOMAIN_MAP["search"]
    vuln = d["vuln"]
    blue = d["blue_action"]
    st = domain_state or {}
    is_hi = lang == "hi"

    if role == "red":
        if st.get("patched"):
            step = "Target Patched — Pivot Domain" if not is_hi else "Target Patch Ho Chuka Hai — Doosra Domain Try Karein"
            next_action = (
                f"Blue Team secured {d['domain']} ({blue['label']}). Pick another unpatched Zoloto domain from the 15-app launcher."
                if not is_hi
                else f"Blue Team ne {d['domain']} ko secure kar diya hai ({blue['label']}). 15-domain list se koi aur domain chunein."
            )
        elif not st.get("recon_done"):
            step = f"Step 1/2: Recon on {d['domain']}" if not is_hi else f"Step 1/2: {d['domain']} par Recon Karein"
            next_action = (
                f"Click 'Run Recon' to enumerate port {d['port']} ({d['service']}) and locate `{vuln['endpoint']}`."
                if not is_hi
                else f"'Run Recon' dabayein taaki port {d['port']} ({d['service']}) aur `{vuln['endpoint']}` ka pata chale."
            )
        elif not st.get("compromised"):
            step = f"Step 2/2: Exploit {vuln['title']}" if not is_hi else f"Step 2/2: {vuln['title']} Exploit Karein"
            next_action = (
                f"Test the payload at `{vuln['endpoint']}` using 'Launch Exploit' to capture `{vuln['flag']}`."
                if not is_hi
                else f"`{vuln['endpoint']}` par payload run karne ke liye 'Launch Exploit' click karein aur flag haasil karein."
            )
        else:
            step = f"Compromised! Flag: {st.get('captured_flag') or vuln['flag']}"
            next_action = (
                "Notice how Blue telemetry flagged this activity. Switch to another domain or switch to Blue Team to learn how to patch it."
                if not is_hi
                else "Dekhein kaise Blue Team logs mein alert generate hua. Ab naya domain explore karein ya Blue Team mode mein ise fix karna seekhein."
            )
    elif role == "blue":
        if st.get("patched"):
            step = f"Hardened: {d['domain']}" if not is_hi else f"Surakshit: {d['domain']}"
            next_action = (
                "This domain is patched against automated Red Team attacks. Check the SIEM Feed for another domain under attack!"
                if not is_hi
                else "Yeh domain ab secure hai. Live SIEM Feed mein dekhein ki automated Red Team ab kis domain par attack kar rahi hai!"
            )
        elif not st.get("inspected"):
            step = f"Step 1/2: Inspect Telemetry on {d['domain']}" if not is_hi else f"Step 1/2: {d['domain']} ke Logs Inspect Karein"
            next_action = (
                f"Click 'Inspect SIEM & Traffic' to see the alert (`{blue['siem_indicator']}`) and understand why the attack works."
                if not is_hi
                else f"'Inspect SIEM & Traffic' click karein taaki attack ka reason aur network clue samajh aaye."
            )
        else:
            step = f"Step 2/2: Patch & Block Attacker on {d['domain']}" if not is_hi else f"Step 2/2: Patch Lagayein aur Attacker IP Block Karein"
            next_action = (
                f"Click '{blue['label']}' (and block `{st.get('last_attacker_ip') or 'attacker IP'}` if active) to stop the breach."
                if not is_hi
                else f"Breach rokne ke liye '{blue['label']}' par click karein aur active attacker IP ko WAF par block karein."
            )
    else:  # normal observer mode
        step = f"Observing {d['name']} ({d['domain']})" if not is_hi else f"{d['name']} ({d['domain']}) Live Dekhein"
        next_action = (
            "Use Zoloto normally (search, check Mail/Drive) while watching automated Red & Blue Team events unfold in real time."
            if not is_hi
            else "Zoloto ko normal user ki tarah use karein aur live timeline mein dekhein ki Red Team kaise attack aur Blue Team kaise defend karti hai."
        )

    if is_hi:
        why = f"[Kaaran / Why] {vuln['why_reason']}"
        technique = f"[Technique: {vuln['cwe']} · {vuln['mitre']}] {vuln['technique']}"
        impact = f"[Asar / Impact] {vuln['impact']}"
    else:
        why = vuln["why_reason"]
        technique = f"{vuln['cwe']} ({vuln['owasp']} · {vuln['mitre']}): {vuln['technique']}"
        impact = vuln["impact"]

    return {
        "domain_id": d["id"],
        "domain": d["domain"],
        "role": role,
        "lang": lang,
        "step_title": step,
        "why_reason": why,
        "technique": technique,
        "impact": impact,
        "next_action": next_action,
        "fix_summary": blue["patch_summary"],
        "sample_payload": vuln["sample_payload"],
    }


def answer_question(question: str, role: str, domain_id: str, domain_state: dict, lang: str = "en") -> dict:
    """Answer a student's question locally using contextual Zoloto + Pavitra knowledge."""
    q = (question or "").strip().lower()
    d = DOMAIN_MAP.get(domain_id) or DOMAIN_MAP["search"]
    vuln = d["vuln"]
    blue = d["blue_action"]
    guidance = get_step_guidance(role, domain_id, domain_state, lang)
    is_hi = lang == "hi"

    if not q:
        return {
            "reply": guidance["next_action"],
            "guidance": guidance,
        }

    # Topic matching
    if any(k in q for k in ("why", "reason", "kyu", "kyon", "kaaran")):
        reply = (
            f"Why {d['domain']} is vulnerable ({vuln['cwe']}): {vuln['why_reason']}"
            if not is_hi
            else f"{d['domain']} mein yeh flaw kyon hai ({vuln['cwe']}): {vuln['why_reason']}"
        )
    elif any(k in q for k in ("technique", "how", "kaise", "payload", "exploit")):
        reply = (
            f"Technique ({vuln['mitre']}): {vuln['technique']} Example payload: `{vuln['sample_payload']}`"
            if not is_hi
            else f"Attack Technique ({vuln['mitre']}): {vuln['technique']} Example: `{vuln['sample_payload']}`"
        )
    elif any(k in q for k in ("impact", "asar", "damage", "risk")):
        reply = (
            f"Impact on Zoloto ({vuln['severity']}): {vuln['impact']}"
            if not is_hi
            else f"Zoloto par Impact ({vuln['severity']}): {vuln['impact']}"
        )
    elif any(k in q for k in ("fix", "patch", "defend", "blue", "secure", "bachaye", "rok")):
        reply = (
            f"Blue Team Fix ({blue['label']}): {blue['patch_summary']} Telemetry clue: {blue['siem_indicator']}"
            if not is_hi
            else f"Blue Team Fix ({blue['label']}): {blue['patch_summary']} Log clue: {blue['siem_indicator']}"
        )
    elif any(k in q for k in ("npath", "wavetrace", "netra", "scan", "packet")):
        reply = (
            f"How Pavitra tools connect here: NPath scans open port {d['port']} ({d['service']}), "
            f"WaveTrace spots wire clues ({blue['network_indicator']}), and Zoloto lets you practice {vuln['title']} safely."
            if not is_hi
            else f"Pavitra tools connection: NPath port {d['port']} ({d['service']}) scan karta hai, "
            f"WaveTrace network traffic mein clue ({blue['network_indicator']}) pakadta hai, aur Zoloto mein aap live practice karte hain."
        )
    elif any(k in q for k in ("next", "step", "help", "aage", "kya")):
        reply = f"{guidance['step_title']} → {guidance['next_action']}"
    else:
        # Check if user asked about another Zoloto domain by name
        matched_domain = None
        for item in DOMAIN_MAP.values():
            if item["id"] in q or item["domain"] in q or item["short"].lower() in q:
                matched_domain = item
                break
        if matched_domain:
            mv = matched_domain["vuln"]
            reply = (
                f"{matched_domain['domain']} ({matched_domain['name']}): {mv['title']} ({mv['cwe']}, {mv['severity']}). "
                f"Reason: {mv['why_reason']} Impact: {mv['impact']}"
            )
        else:
            reply = (
                f"[{d['domain']} · {vuln['title']}]\n"
                f"• Why: {vuln['why_reason']}\n"
                f"• Technique: {vuln['technique']}\n"
                f"• Impact: {vuln['impact']}\n"
                f"• Next: {guidance['next_action']}"
            )

    return {
        "reply": reply,
        "guidance": guidance,
    }
