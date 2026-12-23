/**
 * Single place where GSAP plugins are registered.
 * Every module imports gsap and plugins from here, never from 'gsap' directly,
 * so registration always happens before use.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { Draggable } from 'gsap/Draggable';
import { InertiaPlugin } from 'gsap/InertiaPlugin';
import { CustomEase } from 'gsap/CustomEase';

gsap.registerPlugin(ScrollTrigger, SplitText, Draggable, InertiaPlugin, CustomEase);

// The bars of a phone's browser slide in and out all the time: not a new layout.
ScrollTrigger.config({ ignoreMobileResize: true });

/*
 * The shared motion vocabulary. CSS has the same curves in tokens.css
 * (--ease-out, --ease-in-out, --ease-flash), so JS and CSS motion feel alike.
 */
CustomEase.create('oath.out', '0.16, 1, 0.3, 1');
CustomEase.create('oath.inOut', '0.65, 0, 0.35, 1');
CustomEase.create('oath.flash', '0.2, 0.9, 0.1, 1');

export { gsap, ScrollTrigger, SplitText, Draggable, InertiaPlugin, CustomEase };
