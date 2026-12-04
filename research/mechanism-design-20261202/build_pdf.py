"""Build the report as real LaTeX, compile it, and render all pages for inspection."""
from pathlib import Path
import re
import shutil
import subprocess

ROOT=Path(__file__).resolve().parent
BUILD=ROOT/"tmp"/"pdfs"
OUT=ROOT.parents[1]/"output"/"pdf"
BUILD.mkdir(parents=True,exist_ok=True)
OUT.mkdir(parents=True,exist_ok=True)
source=(ROOT/"RESEARCH.md").read_text()
source=re.sub(r"^# STARR Mechanism Research\n", "", source)
source=re.sub(r"^(##) \d+\. ", r"\1 ", source,flags=re.M)
# The user requested genuine numbered LaTeX equations, not screenshots.
def equation(match):
    body=match.group(1).strip()
    if "f_{buy}" in body:
        body=r"""\begin{aligned}
e&=\frac{xP_{obs}}{xP_{obs}+y}-\frac12,\\
f_{buy}&=\operatorname{clip}\left(f_0+a\hat\sigma\sqrt{age+\Delta t}-\kappa e\right),\\
f_{sell}&=\operatorname{clip}\left(f_0+a\hat\sigma\sqrt{age+\Delta t}+\kappa e\right).
\end{aligned}"""
    elif "e(u)=" in body:
        body=r"""\begin{aligned}
e(u)&=\max\{\eta\log(\hat P/p(u))-f-\epsilon,0\},\\
C&=\int_0^v[e(u)-(1-\lambda a)\min(e(u),m)]\,du.
\end{aligned}"""
    elif "R_{min}=" in body:
        body=r"""\begin{aligned}
R_{min}&=\widehat{LVR}+C_{LP}+buffer,\\
R_{max}&=E[eligible\ fee\ income+manager\ strategy\ P\&L]\\
&\quad-C_{manager}-required\ margin.
\end{aligned}"""
    return "\\begin{equation}\n"+body+"\n\\end{equation}"
source=re.sub(r"\\\[\s*(.*?)\s*\\\]",equation,source,flags=re.S)
source=source.replace("## Markowitz, Minkowski and Avellaneda-Stoikov", "## Markowitz, Minkowski and Avellaneda-Stoikov")
source=source.replace("## Markowitz, Minkowski and Avellaneda–Stoikov", "\n![Normal synthetic mechanism outcomes. Numbers identify policies; the auction is an idealized transfer comparator.](figures/pdf_mechanism_tradeoffs.png){width=100%}\n\n## Markowitz, Minkowski and Avellaneda–Stoikov")
source=source.replace("## A feasible economic envelope before further complexity", "\n![Annual tail losses in the separate basket experiment. Both allocations retain 20% cash; tail estimates use ten paths.](figures/pdf_allocation_tail.png){width=100%}\n\n## A feasible economic envelope before further complexity")
source=source.replace("## Verification and reproducibility", "## Verification and reproducibility")
# Stable, printable labels; ordinary hyphens avoid hidden nonbreaking glyphs.
for ch in ("\u2010","\u2011","\u2012","\u2013","\u2014","\u2212"):
    source=source.replace(ch,"-")
source=source.replace("“",'"').replace("”",'"').replace("’", "'")
refs=[
("Atrium Academy", "Uniswap Hook Incubator: 2025 Wrapped; Request for Hooks", "https://blog.atrium.academy/uniswap-hook-incubator-2025-wrapped"),
("Pecerskis, T.", "BRO-AMM: A Bonded Reconciliation Oracle AMM as a Low-Risk DeFi Primitive (2026), rendered paper", "https://github.com/peersky/ammbro/blob/main/paper.rendered.md"),
("Adams, Moallemi, Reynolds and Robinson", "am-AMM: An Auction-Managed Automated Market Maker", "https://arxiv.org/abs/2403.03367"),
("Sorella Labs", "Angstrom implementation overview", "https://github.com/SorellaLabs/angstrom/blob/main/contracts/docs/overview.md"),
("Canidio and Fritsch", "FM-AMM and batch-trading research (arXiv:2307.02074)", "https://arxiv.org/abs/2307.02074"),
("CoW Protocol", "Historical CoW AMM settlement design", "https://github.com/cowprotocol/cow-amm/blob/main/docs/amm.md"),
("DODO", "The mathematical principle of PMM", "https://docs.dodoex.io/en/product/pmm-algorithm/the-mathematical-principle-of-pmm"),
("Baggiani, Herdegen and Sanchez-Betancourt", "Optimal Dynamic Fees in Automated Market Makers", "https://arxiv.org/abs/2506.02869"),
("Avellaneda and Stoikov", "High-frequency trading in a limit order book (2008)", "https://math.nyu.edu/inmemoriam/avellaneda/HighFrequencyTrading.pdf"),
("Markowitz, H.", "Portfolio Selection (1952)", "https://onlinelibrary.wiley.com/doi/abs/10.1111/j.1540-6261.1952.tb01525.x"),
("Angeris and colleagues", "The geometry of constant function market makers", "https://arxiv.org/abs/2308.08066"),
("Angeris, Evans, Chitra and Boyd", "Optimal Routing for Constant Function Market Makers", "https://web.stanford.edu/~boyd/papers/cfmm_routing.html"),
("Ledoit and Wolf", "Honey, I Shrunk the Sample Covariance Matrix", "https://ledoit.net/honey.pdf"),
("Rockafellar and Uryasev", "Optimization of Conditional Value-at-Risk", "https://sites.math.washington.edu/~rtr/papers/rtr179-CVaR1.pdf"),
("Milionis, Moallemi, Roughgarden and Zhang", "Automated Market Making and Loss-Versus-Rebalancing", "https://arxiv.org/abs/2208.06046"),
("Robinhood", "Stock Tokens technical documentation", "https://docs.robinhood.com/chain/stock-tokens/"),
]
source+="\n\\newpage\n\n## References\n\nPrimary papers, protocol documentation and organizer sources inspected for this research. External pages may change. Our simulation does not reproduce the empirical results of these authors.\n\n"
for i,(author,title,url) in enumerate(refs,1):
    source+=f"{i}. **{author}.** {title}. \\url{{{url}}}\n\n"
(BUILD/"report.md").write_text(source)
header=r"""\usepackage{fancyhdr}
\usepackage{titlesec}
\usepackage{float}
\definecolor{starrblue}{HTML}{173D53}
\AtBeginDocument{\hypersetup{linkcolor=starrblue,urlcolor=starrblue}}
\pagestyle{fancy}
\fancyhf{}
\fancyhead[L]{\small\sffamily STARR / Mechanism research}
\fancyhead[R]{\small\sffamily 2 December 2026}
\fancyfoot[L]{\scriptsize Synthetic experiments; conditional conclusions}
\fancyfoot[R]{\small\thepage}
\fancypagestyle{plain}{
\fancyhf{}
\fancyhead[L]{\small\sffamily STARR / Mechanism research}
\fancyhead[R]{\small\sffamily 2 December 2026}
\fancyfoot[L]{\scriptsize Synthetic experiments; conditional conclusions}
\fancyfoot[R]{\small\thepage}
}
\setlength{\headheight}{14pt}
\setlength{\emergencystretch}{3em}
\titlespacing*{\section}{0pt}{1.3em}{0.6em}
\titleformat{\section}{\large\sffamily\bfseries\color{starrblue}}{\thesection}{0.6em}{}
\titleformat{\subsection}{\normalsize\sffamily\bfseries\color{starrblue}}{\thesubsection}{0.6em}{}
\floatplacement{figure}{H}
\setlength{\abovecaptionskip}{5pt}
\setlength{\belowcaptionskip}{7pt}
"""
(BUILD/"header.tex").write_text(header)
tex=ROOT/"STARR-Mechanism-Design-Analysis.tex"
command=["pandoc",str(BUILD/"report.md"),"--from=markdown+tex_math_single_backslash-tex_math_dollars", "--to=latex", "--standalone", "--number-sections", "--shift-heading-level-by=-1", "--resource-path",str(ROOT),
         "--metadata","title=STARR: Mechanism Design, Risk and LP/Trader Value",
         "--metadata","subtitle=Evidence, synthetic experiments and a practical product direction",
         "--metadata","date=2 December 2026", "--variable","documentclass=article",
         "--variable","fontsize=10pt","--variable","geometry=a4paper,margin=19mm",
         "--variable","colorlinks=true", "--include-in-header",str(BUILD/"header.tex"), "--output",str(tex)]
subprocess.run(command,check=True,cwd=ROOT)
for _ in range(2):
    result=subprocess.run(["xelatex","-interaction=nonstopmode","-halt-on-error","-output-directory",str(BUILD),str(tex)],cwd=ROOT,text=True,capture_output=True)
    (BUILD/"compile-output.txt").write_text(result.stdout+result.stderr)
    if result.returncode:
        print(result.stdout[-6000:])
        raise SystemExit(result.returncode)
output=OUT/"STARR-Mechanism-Design-Analysis.pdf"
shutil.copyfile(BUILD/"STARR-Mechanism-Design-Analysis.pdf",output)
subprocess.run(["pdftotext","-layout",str(output),str(BUILD/"extracted.txt")],check=True)
subprocess.run(["pdftoppm","-r","100","-png",str(output),str(BUILD/"page")],check=True)
print(output)
subprocess.run(["pdfinfo",str(output)],check=True)
