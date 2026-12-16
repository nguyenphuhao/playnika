// Bản dev: /#noel=<cảnh> dựng một khung hình tĩnh của truyện Ông già Noel để duyệt nhân vật và bối cảnh.
// scripts chụp lại bằng Playwright (window.__noelReady = true khi vẽ xong).

import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { disposeKit } from './kit'
import { SHOTS } from './shots'

export function NoelPreview({ shot }: { shot: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const host = ref.current!
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(1)
    renderer.setSize(host.clientWidth, host.clientHeight)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.1
    host.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(40, host.clientWidth / host.clientHeight, 0.1, 2000)
    const build = SHOTS[shot] ?? SHOTS.cast
    build(scene, camera)
    renderer.render(scene, camera)
    renderer.render(scene, camera)
    ;(window as unknown as { __noelReady?: boolean }).__noelReady = true
    return () => {
      renderer.dispose()
      disposeKit()
      host.removeChild(renderer.domElement)
    }
  }, [shot])
  return <div ref={ref} style={{ position: 'fixed', inset: 0, background: '#000' }} />
}
