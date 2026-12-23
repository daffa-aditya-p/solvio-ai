# Solvio.AI design direction

Solvio is an after-sales workbench for furniture parts. The operator should be able to identify the case, see what is blocking it, and take the next permitted action without hunting through widgets.

Direction: a warm timber workshop around a light operational ledger. Rich walnut material language from furniture references frames the work; evidence and records stay light like printed work orders. ENERGY 3 on entry, 2 in the workbench / RHYTHM 3 / MOTION 2.

- Canvas: light oak paper `#F1E2CB` with a subtle grain. Surface: `#FFFAF1`. Ink: `#2B1B12`. Walnut navigation and the login plate use layered CSS plank seams and grain (`--wood-dark`) so the wood texture feels rich without a heavy photo or hurting reading contrast. Texture never sits behind body text, tables, or evidence.
- Accent: kiln red `#9B3D2E` identifies the primary action. Olive `#4C612E` is reserved for supervisor approval, so approving reads differently from ordinary primary actions. Oak and brass are material tones, not competing semantic status colors. Amber, red, and green carry case semantics; KITO retains its original palette.
- Typography: Georgia is reserved for large work-order headlines because its printed forms recall furniture catalogues and shop tickets. Plus Jakarta Sans handles small labels and body copy, with tabular figures for case numbers, timestamps, and quantities.
- Identity: the existing KITO mascot takes the place of invented hero art, framed like a reference specimen on the login page. Sidebar destinations carry icons and only link to real pages; no placeholder menu items.
- Layout: the queue pairs an editorial heading with pill status shortcuts, a filter card, and a case register. The detail view is three section columns on wide screens: order/BOM context and evidence, KITO investigation checklist and timeline, then a sticky resolution column so the proposal and approval controls stay in reach. A sticky section nav (Ringkasan, Konteks & bukti, Investigasi KITO, Proposal, Riwayat) anchors within the page instead of hiding content behind tabs. On mobile, a pending decision moves first. Approval controls state their consequence before the buttons: approval creates a reservation/request, it does not ship or complete the case.
- Motion: the case file enters once, a changed status briefly settles in, and new timeline entries appear in place. Polling never restarts motion on unchanged content. Menus use a short reveal and controls give immediate press feedback. Reduced motion removes these effects, including smooth scrolling.
- Keep the current light theme so evidence, label text, and status treatments share a stable viewing context. Reserve strong shadows for overlays; cards use a soft warm shadow.

## Shared portal palette

Landing and workspace share `brand-paper` (#F7EFDF), `brand-walnut` (#352316), `brand-brass` (#E8C38C), and muted ink (#675541). Workspace retains its light-oak canvas (#F1E2CB) and ivory panels (#FFFAF1) for dense records. All neutral component colors use theme tokens instead of legacy cool-gray literals. KITO artwork is unchanged. Olive means success/approval; red and amber retain their error/warning meaning. Login reuses the generated showroom photo with a dark readability overlay. Desktop and mobile navigation both link back to WoodCraft.

## WoodCraft public entry

Landing `/` uses warm timber editorial for furniture browsers and the support team. ENERGY 3 / RHYTHM 3 / MOTION 2. The walnut photograph and warm serif title open the story. An existing wood wave connects the photograph to the assembly and material details. The sticky header changes from transparent to a compact ivory surface so the links stay legible without taking over the photograph.

Use the existing local, AI-generated catalog renders, not photographs of inventory. The desktop overlay preserves the view of the table on the right while keeping copy legible on the left, and mobile keeps a darker crop behind the text. The full gallery gives open shelving the widest frame because its separate bays make modular construction most visible. The gallery returns to the ordinary grid when filtered. Search filters those collections; the cart is an empty-state dialog, not checkout.

The Care Hub starts with a missing table leg, then shows the example case as a light work ticket on warm sand. The care shift separates support from browsing; light surfaces keep the case readable. KITO is the existing mascot. The footer discloses the sample and distinguishes manual completion from courier tracking.

Motion is limited to hero entry, once-only section reveals, hover feedback, and the cream-to-sand surface transition. These cues mark changes in focus without delaying navigation. Reduced-motion rules suppress them. Workspace styles and behavior remain separate.

References: [Props Furniture](https://www.awwwards.com/sites/props-furniture) for a marketable catalog with distinct browsing destinations; [Grain](https://dribbble.com/shots/27838120-Grain-Furniture-E-Commerce-Website-UI-UX-Design-Concept) for photography-led hierarchy and serif type; [IKEA missing-parts support](https://www.ikea.com/us/en/customer-service/knowledge/articles/93d34e4a-3b1c-4989-812e-acdcfaf56ee8.html) for plain-language order and parts cues. None of their visuals, wording, or service promises ship here.
