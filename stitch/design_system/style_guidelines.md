## Brand & Style
The design system for AuraSpend is rooted in a "Liquid Glass" aesthetic—a highly refined evolution of glassmorphism tailored for a mobile-first expense management experience. It prioritizes clarity, precision, and a premium tactile feel. The interface is designed to evoke a sense of calm financial control through high-fidelity translucency and structured information density.

The style leverages a two-tier material architecture:
- **Flat Content Layer:** Solid, high-contrast surfaces for primary data entry and long-form reading.
- **Liquid Glass Control Layer:** Elevated, semi-transparent surfaces for navigation, modals, and primary actions, utilizing heavy backdrop saturation and specular highlights to create depth without visual clutter.

## Layout & Spacing
AuraSpend follows a mobile-first, fluid-width layout logic. 

- **Margins:** Standard horizontal safe-area margin is 16px.
- **Rhythm:** Vertical spacing between cards follows a 12px increment. Larger semantic sections are separated by 32px.
- **The Sheet Model:** "Liquid Glass" layers often appear as bottom sheets. These should have a maximum width of 600px on tablet/desktop but remain pinned to the bottom of the viewport on mobile devices.
- **Grid:** Use a 4-column layout for mobile dashboards, primarily for quick-action icons and category chips.

## Elevation & Depth
Depth is created through material properties rather than traditional drop shadows.

- **Tier 1 (Flat Content):** Solid #FFFFFF cards. These use a 0.5px #E5E5EA border to separate themselves from the #F2F2F7 background. No shadows.
- **Tier 2 (Liquid Glass):** Floating elements (Tab bars, Navigation bars, Modals).
    - **Backdrop Blur:** 20px.
    - **Saturation:** 180% to make background colors "pop" through the glass.
    - **Fill:** White at 75%–85% opacity.
    - **Specular Highlight:** A 0.5px inner border at the top (white, 40% opacity) to simulate light hitting the edge of the glass.

## Components
Consistent component styling maintains the high-fidelity iOS aesthetic.

- **Buttons:** 
    - **Primary:** Solid #007AFF with white text. 12px radius. 
    - **Secondary:** Liquid Glass fill with #007AFF text.
- **Iconography:** Use 1.5px single-line stroke icons. Icons must never be filled, even in active states (use color shifts or weight shifts instead).
- **Cards:** Solid white (#FFFFFF) with a 0.5px hairline border (#E5E5EA). No shadow. Inner padding should be a consistent 20px.
- **Input Fields:** Minimalist design with a 0.5px bottom border only, or a 12px rounded light-grey (#E5E5EA) subtle fill for search bars.
- **Budget Chips:** Use the pale status colors (Mint/Amber/Coral) as background fills. Text inside chips should remain dark or primary blue for legibility.
- **Tab Bar:** Liquid Glass material, pinned to the bottom with 0.5px top border highlight.