"""Question analysis and sentence scoring for literature answers. Pure Python, no network."""
import difflib
import math
import re

from app.rag.domain_router import DOMAIN_VOCABULARY

# Variants that name the same thing. The first entry is the label shown to users.
SYNONYMS = [
    ("Alzheimer's disease", "alzheimer", "alzheimers", "alzheimer disease"),
    ("mild cognitive impairment", "MCI"),
    ("dementia", "dementias"),
    ("cognitive decline", "cognitive impairment", "cognitive deterioration"),
    ("cognition", "cognitive function", "cognitive performance", "cognitive outcomes", "memory"),
    ("gut microbiome", "gut microbiota", "intestinal microbiota", "intestinal microbiome",
     "gut flora", "intestinal flora", "gut bacteria", "fecal microbiota", "faecal microbiota"),
    ("gut-brain axis", "gut brain axis", "microbiota gut brain axis", "brain gut axis"),
    ("dysbiosis", "microbial imbalance"),
    ("short-chain fatty acids", "short chain fatty acid", "SCFA", "SCFAs"),
    ("lipopolysaccharide", "LPS", "endotoxin"),
    ("fecal microbiota transplantation", "faecal microbiota transplantation",
     "fecal microbiota transplant", "FMT"),
    ("amyloid", "amyloid beta", "abeta", "aβ", "amyloid-β"),
    ("phosphorylated tau", "p tau", "ptau", "phospho tau"),
    ("cerebrospinal fluid", "CSF"),
    ("positron emission tomography", "PET"),
    ("magnetic resonance imaging", "MRI"),
    ("apolipoprotein E", "APOE", "APOE4", "apoe ε4"),
    ("proton pump inhibitors", "proton pump inhibitor", "PPI", "PPIs", "omeprazole"),
    ("cholinesterase inhibitors", "cholinesterase inhibitor", "acetylcholinesterase inhibitor",
     "donepezil", "rivastigmine", "galantamine"),
    ("blood-brain barrier", "blood brain barrier", "BBB"),
    ("neuroinflammation", "neuroinflammatory", "brain inflammation"),
    ("immunosenescence", "immune aging", "immune ageing"),
    ("bile acids", "bile acid"),
    ("p-glycoprotein", "p glycoprotein", "pgp", "ABCB1"),
    ("neurofilament light", "nfl", "neurofilament light chain"),
    ("type 2 diabetes", "type 2 diabetes mellitus", "T2DM"),
    ("machine learning", "deep learning"),
    ("probiotics", "probiotic"),
    ("frailty", "frail"),
    ("mortality", "death"),
]
# Short or ambiguous names count only when written in this exact case.
CASED = {"MCI", "PET", "PPI", "PPIs", "FMT", "AD", "BBB", "LPS", "MRI", "CSF", "SCFA", "SCFAs", "T2DM", "APOE"}

STOP = set("""producing mention mentions mentioned mentioning a about above after all also am an and any are as at be because been before being between both but
by can could did do does doing during each etc explain few find finding findings for found from further give had has
have having how however i if in indicate indicated into is it its itself know known known like made main make many may me
might more most much must my no nor not now of on only or other our out over own paper papers patient patients people
please possible provide publication publications regarding related relation relationship relationships relate relates
report reported reports research result results role said same say saying says scientific seen shall she should show
showed shown shows since so some study studies studied such summarise summarize tell than that the their them then there
these they thing this those through to too under until up us use used using various versus very via vs was we were what
whats when where whether which while who whom whose why will with within without would you your affect affects affected
affecting associate associated association associations between cause caused causes causing change changed changes
connected connection contribute contributes different difference differences effect effects evidence exist exists
happen help helps impact impacts important increase increased increases influence influences involved know latest
lead leads link linked literature measured mean means need new play plays recent recently reduce reduced reduces
describe described describes define definition discuss discussed examined examine investigate investigated literature
author authors article articles journal work works available current currently good improve improves improved alter altered alteration alterations accurate
accurately against et al accuracy detect detecting detected detection happening
person individual individuals human humans subject subjects level levels high higher low lower""".split())

WORD = re.compile(r"[^\W_]+(?:['’][^\W_]+)?", re.UNICODE)
RESULT_CUE = re.compile(
    r"\b(?:we found|we observed|results? (?:show|suggest|indicat)|findings|was associated|were associated|"
    r"is associated|are associated|significant|conclu|increased|decreased|reduced|lower|higher|"
    r"demonstrat|revealed|showed|suggest)\w*", re.I)
AIM_CUE = re.compile(
    r"\b(?:aims? (?:of|to|was|were)|aimed|objective|purpose of|we sought|we investigated whether|this review|"
    r"we (?:review|discuss|summari[sz]e)|remains? (?:unclear|unknown|elusive)|to (?:investigate|evaluate|"
    r"determine|examine|assess|explore)|protocol|here we|will be)\b", re.I)
DEFINITION_CUE = re.compile(r"\b(?:is|are|refers? to|defined as|characteri[sz]ed by)\b", re.I)
SECTION = re.compile(r"^(?:(results?|findings|conclusions?|interpretation)|(background|introduction|objectives?|aims?|"
                     r"purpose|methods?|design|context|importance|rationale))\b[^.:]{0,25}:", re.I)
ANIMAL = re.compile(r"\b(?:mice|mouse|murine|rats?|drosophila|zebrafish|5x?FAD|3xTg\S*|APP/PS1|transgenic|"
                    r"elegans|in vitro|cell lines?|SH-SY5Y)\b", re.I)
SYNTHESIS = re.compile(r"meta-analysis|systematic review|randomized controlled trial", re.I)
ADJUSTMENT = re.compile(r"\b(?:adjust(?:ed|ing)|correct(?:ed|ing)|control(?:led|ling)) for\b|\bcovariates?\b", re.I)
ABBREVIATION = re.compile(r"(?:\b(?:et al|e\.g|i\.e|vs|cf|approx|no|fig|dr|spp?|ca|resp|incl|subsp|var)\.|(?<![\w'’])(?-i:[A-Z])\.)$", re.I)


def stem(word):
    """Light suffix folding, applied to both questions and source sentences."""
    word = re.sub(r"['’]s?$", "", word.lower())
    if len(word) > 4:
        for suffix, keep in (("ies", "y"), ("sses", "ss"), ("ing", ""), ("ed", ""), ("es", "e"), ("s", "")):
            if word.endswith(suffix) and len(word) - len(suffix) >= 3 and not word.endswith(("ss", "us", "is")):
                word = word[:-len(suffix)] + keep
                break
    return word[:-1] if len(word) > 4 and word.endswith("e") else word


def tokens(text):
    return [stem(w) for w in WORD.findall(text)]


def _variant_hit(variant, text, folded):
    if variant in CASED:
        return bool(re.search(rf"(?<!\w){re.escape(variant)}(?!\w)", text))
    return f" {' '.join(tokens(variant))} " in folded


def concepts(question):
    """Ordered list of concepts. Each is a list of equivalent phrases; any one satisfies it."""
    out, folded, covered = [], f" {' '.join(tokens(question))} ", set()
    if re.search(r"(?<!\w)AD(?!\w)", question) or re.search(r"^\W*(?:what is|define|explain) ad\W*$", question, re.I):
        out.append(list(SYNONYMS[0]))
        covered.add("ad")
    for group in SYNONYMS:
        # Skip a shorter name already contained in a longer one ("cognitive impairment" in "mild cognitive impairment").
        hits = [v for v in group if _variant_hit(v, question, folded)
                and not (out and set(tokens(v)) <= covered)]
        if hits:
            if list(group) not in out:
                out.append(list(group))
            for v in hits:
                covered.update(tokens(v))
    if any(g[0] == SYNONYMS[0][0] for g in out):
        covered.add("disease")
        covered.add(stem("disease"))
    for word in WORD.findall(question):
        base = stem(word)
        if base in covered or word.lower() in STOP or base in STOP or len(word) < 2:
            continue
        covered.add(base)
        out.append([word])
    return out


AUTHOR = re.compile(r"\b([A-Z][\w'’-]+)(?:,? (?:and|&) [A-Z][\w'’-]+)?(?:,? et al\b\.?| and colleagues\b|(?<=\w)'s (?:study|paper|team)\b)"
                    r"|\bdid ([A-Z][\w'’-]+) (?:find|report|conclude|observe|publish|write|discover)\b")


def split_author(question):
    """(author named in the question or None, question without the name)."""
    m = AUTHOR.search(question)
    if not m:
        return None, question
    name = m[1] or m[2]
    return name, question[:m.start()] + " " + question[m.end():]


def question_type(question):
    q = question.strip().lower()
    if re.match(r"how many (?:papers|studies|articles|publications)\b", q):
        return "count"
    if re.match(r"(?:what (?:is|are|does .+ mean)|define|explain)\b", q):
        return "definition"
    if re.match(r"(?:is|are|does|do|did|can|could|has|have|will|was|were)\b", q):
        return "yes_no"
    if re.match(r"(?:which|who|where)\b.*\b(?:study|paper|article|authors?|work)\b", q):
        return "known_item"
    return "open"


def sentences(text):
    """Yield (offset, sentence) with exact source offsets; abbreviations do not end a sentence."""
    start = 0
    for m in re.finditer(r"[.!?](?:[\"')\]]*)\s+(?=[\"'(\[]?[A-Z0-9])", text):
        piece = text[start:m.end()].rstrip()
        if ABBREVIATION.search(piece):
            continue
        if piece.strip():
            yield start + len(text[start:m.end()]) - len(text[start:m.end()].lstrip()), piece.strip()
        start = m.end()
    tail = text[start:]
    if tail.strip():
        yield start + len(tail) - len(tail.lstrip()), tail.strip()


def matched(groups, text):
    folded = f" {' '.join(tokens(text))} "
    return [any(_variant_hit(v, text, folded) for v in group) for group in groups]


def score_passage(groups, weights, title, body, kind="open"):
    """Best supporting sentence in a passage: (score, sentence, offset, sentence coverage, passage coverage)."""
    total = sum(weights) or 1.0
    in_title = matched(groups, title)
    in_body = matched(groups, body)
    passage = sum(w for w, a, b in zip(weights, in_title, in_body) if a or b) / total
    named = sum(w for w, t in zip(weights, in_title) if t) / total
    best = None
    for offset, text in sentences(body):
        if len(text) < 25:
            continue
        hit = matched(groups, text)
        direct = sum(w for w, h in zip(weights, hit) if h) / total
        if not groups:
            direct = 1.0  # Only an author was named; any finding in the paper will do.
        if not direct:
            continue
        # A sentence may rely on its own title for part of the question's context.
        context = sum(w for w, h, t in zip(weights, hit, in_title) if h or t) / total
        value = 0.6 * direct + 0.3 * context + 0.3 * passage + 0.2 * named
        value -= 0.1 * bool(ADJUSTMENT.search(text))
        value += 0.12 * bool(RESULT_CUE.search(text)) - 0.2 * bool(AIM_CUE.search(text))
        section = SECTION.match(text)
        if section:
            value += 0.1 if section[1] else -0.25
        if kind == "definition":
            value += 0.1 * bool(DEFINITION_CUE.search(text))
            opening = re.match(r"(?:the |an? )?([\w' -]{2,60}?)(?: \([^)]*\))?,? (?:is|are|refers?|describes|involves) ", text, re.I)
            if opening and any(matched(groups, opening[1])):
                value += 0.35 + 0.5 * bool(re.match(r"(?:an?|the (?:most|leading|main)|one of|defined|characteri[sz]ed)\b",
                                                    text[opening.end():], re.I))
        value -= 0.05 * max(0.0, math.log(len(text) / 220)) + 0.15 * text.endswith("?")
        if best is None or value > best[0]:
            best = (value, text, offset, direct, passage)
    return best


def known_spelling(word):
    """Synonym group or domain word that a misspelling most likely meant, or None."""
    vocabulary = {}
    for group in SYNONYMS:
        for variant in group:
            if " " not in variant and len(variant) >= 5:
                vocabulary.setdefault(variant.lower(), list(group))
    for name in DOMAIN_VOCABULARY:
        if name.isalpha() and len(name) >= 5:
            vocabulary.setdefault(name, [name])
    close = difflib.get_close_matches(word.lower(), vocabulary, n=1, cutoff=0.82)
    return vocabulary[close[0]] if close and close[0] != word.lower() else None


def idf(count, total):
    return math.log(1 + (total - min(count, total) + 0.5) / (min(count, total) + 0.5))
