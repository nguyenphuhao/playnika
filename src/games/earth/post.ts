// Hậu kỳ của trò Trái Đất ra đời: loá sáng nhẹ (bloom) quanh chỗ rất sáng (Mặt Trời, dung nham, núi lửa, sấm chớp,
// đèn thành phố, thiên thạch), rồi chỉnh màu kiểu phim (ACES) như trước.
//
// Cảnh được vẽ vào một ảnh số thực (HalfFloat) để giữ phần sáng hơn 1, lấy phần sáng đó làm mờ và cộng lại,
// cuối cùng chỉnh màu ra màn hình. Để nhẹ bộ nhớ đồ hoạ (iPad): ảnh cảnh giới hạn khoảng 2,2 triệu điểm ảnh,
// khử răng cưa 2 mẫu; máy không có WebGL2, tạo hỏng, hoặc từng mất WebGL thì vẽ thẳng ra màn hình như cũ.

import * as THREE from 'three'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

const MAX_PIXELS = 2.2e6

export type Post = {
  /** Vẽ một khung hình: `draw` gọi renderer.render như bình thường. */
  render: (draw: () => void, dt: number) => void
  resize: (width: number, height: number) => void
  /** Độ loá và ngưỡng sáng (tính theo màu tuyến tính, 1 = trắng). */
  setBloom: (strength: number, threshold: number) => void
  dispose: () => void
}

export function createPost(renderer: THREE.WebGLRenderer): Post {
  let rt: THREE.WebGLRenderTarget | null = null
  let bloom: UnrealBloomPass | null = null
  let output: OutputPass | null = null
  let on = renderer.capabilities.isWebGL2
  let strength = 0.5
  let threshold = 1

  if (on) {
    try {
      rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 })
      bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), strength, 0.55, threshold)
      output = new OutputPass()
      output.renderToScreen = true
    } catch {
      on = false
    }
  }

  // Mất WebGL (thường do thiếu bộ nhớ): từ đó vẽ thẳng cho nhẹ.
  const onLost = () => {
    on = false
  }
  renderer.domElement.addEventListener('webglcontextlost', onLost)

  return {
    render(draw, dt) {
      if (!on || !rt || !bloom || !output) {
        renderer.setRenderTarget(null)
        draw()
        return
      }
      try {
        renderer.setRenderTarget(rt)
        draw()
        bloom.strength = strength
        bloom.threshold = threshold
        if (strength > 0.001) bloom.render(renderer, rt, rt, dt, false)
        output.render(renderer, rt, rt, dt, false) // ra màn hình (renderToScreen), không ghi vào ảnh đầu tiên
      } catch (err) {
        console.warn('Earth post-processing off:', err)
        on = false
        renderer.setRenderTarget(null)
        draw()
      }
    },
    resize(width, height) {
      if (!rt || !bloom) return
      const pr = Math.min(renderer.getPixelRatio(), Math.sqrt(MAX_PIXELS / Math.max(1, width * height)))
      const w = Math.max(1, Math.round(width * pr))
      const h = Math.max(1, Math.round(height * pr))
      rt.setSize(w, h)
      bloom.setSize(w, h)
    },
    setBloom(s, t) {
      strength = s
      threshold = t
    },
    dispose() {
      renderer.domElement.removeEventListener('webglcontextlost', onLost)
      rt?.dispose()
      bloom?.dispose()
      output?.dispose()
    },
  }
}
