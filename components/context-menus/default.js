import React, { useRef } from 'react'
import useFocusTrap from '../../hooks/useFocusTrap'
import useRovingTabIndex from '../../hooks/useRovingTabIndex'

function DefaultMenu(props) {
    const menuRef = useRef(null)
    useFocusTrap(menuRef, props.active)
    useRovingTabIndex(menuRef, props.active, 'vertical')

    const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            props.onClose?.()
        }
    }

    return (
        <div
            id="default-menu"
            role="menu"
            aria-label="Portfolio links and preferences"
            aria-hidden={!props.active}
            ref={menuRef}
            onKeyDown={handleKeyDown}
            className={(props.active ? " block " : " hidden ") + " cursor-default w-60 bg-slate-950/95 border text-left border-slate-600 rounded-lg text-slate-100 py-1.5 absolute z-50 text-sm shadow-xl backdrop-blur-sm"}
        >

            <a
                rel="noopener noreferrer"
                href="https://www.linkedin.com/in/unnippillil/"
                target="_blank"
                role="menuitem"
                aria-label="LinkedIn"
                className="w-full block cursor-default py-0.5 hover:bg-gray-700 mb-1.5"
            >
                <span className="ml-5"><strong>LinkedIn</strong></span>
            </a>
            <a
                rel="noopener noreferrer"
                href="https://github.com/Alex-Unnippillil"
                target="_blank"
                role="menuitem"
                aria-label="GitHub"
                className="w-full block cursor-default py-0.5 hover:bg-gray-700 mb-1.5"
            >
                <span className="ml-5"><strong>GitHub</strong></span>
            </a>
            <a
                rel="noopener noreferrer"
                href="mailto:alex.j.unnippillil@gmail.com"
                target="_blank"
                role="menuitem"
                aria-label="Contact Me"
                className="w-full block cursor-default py-0.5 hover:bg-gray-700 mb-1.5"
            >
                <span className="ml-5">Contact Me</span>
            </a>
            <div role="separator" className="mx-3 my-1 border-t border-slate-500/50" />
            <button
                type="button"
                onClick={() => props.openApp('settings', { section: 'profiles', setting: 'reset' })}
                role="menuitem"
                aria-label="Reset desktop preferences"
                className="w-full text-left cursor-default py-0.5 hover:bg-gray-700 mb-1.5"
            >
                <span className="ml-5">Reset desktop preferences…</span>
            </button>
        </div>
    )
}

export default DefaultMenu
