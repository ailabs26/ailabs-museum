import { Sprite } from 'three';

/** Three shares one module-level geometry between all sprites and never disposes it. Each renderer
 * that draws a sprite stays subscribed to it, which retains the retired canvas and its page nodes.
 * A renderer that is still live uploads the geometry again on its next frame. */
export function releaseSpriteGeometry() {
  new Sprite().geometry.dispose();
}
