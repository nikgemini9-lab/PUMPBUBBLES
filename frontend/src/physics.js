// Custom force-based physics engine for bubble simulation
// Implements: collision repulsion, cluster attraction, boundary containment, damping

export class PhysicsEngine {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.padding = 60; // keep bubbles away from edges
    this.damping = 0.88; // velocity damping (friction)
    this.clusterStrength = 0.008; // how strongly bubbles are attracted to cluster centers
    this.collisionStrength = 1.2; // collision response strength
    this.maxVelocity = 4;
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
  }

  tick(bubbles) {
    if (!bubbles || bubbles.size === 0) return;

    const nodes = Array.from(bubbles.values());
    const n = nodes.length;

    // 1. Apply cluster gravity (attraction to cluster center)
    for (const node of nodes) {
      const dx = node.clusterCenterX - node.x;
      const dy = node.clusterCenterY - node.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const force = this.clusterStrength * dist;
      node.vx += (dx / dist) * force;
      node.vy += (dy / dist) * force;
    }

    // 2. Collision detection and response using simple O(n²) for n ≤ 300
    // For larger n, a quadtree would be more efficient
    if (n <= 300) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = nodes[i];
          const b = nodes[j];
          const minDist = (a.radius + b.radius) * 1.05; // slight gap
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distSq = dx * dx + dy * dy;

          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq) || 0.01;
            const overlap = minDist - dist;
            const nx = dx / dist;
            const ny = dy / dist;
            const pushForce = (overlap / minDist) * this.collisionStrength * 0.5;

            // Push apart proportional to inverse mass (radius²)
            const totalMass = a.radius * a.radius + b.radius * b.radius;
            const massA = b.radius * b.radius / totalMass;
            const massB = a.radius * a.radius / totalMass;

            a.vx -= nx * pushForce * massA;
            a.vy -= ny * pushForce * massA;
            b.vx += nx * pushForce * massB;
            b.vy += ny * pushForce * massB;
          }
        }
      }
    }

    // 3. Integrate velocity + apply damping + boundary containment
    const pad = this.padding;
    for (const node of nodes) {
      // Smooth radius towards target
      if (node.targetRadius !== undefined) {
        const diff = node.targetRadius - node.radius;
        node.radius += diff * 0.05; // lerp speed
      }

      // Update timers for visual effects
      if (node.pumpTimer > 0) node.pumpTimer -= 0.02;
      if (node.dumpTimer > 0) node.dumpTimer -= 0.02;
      if (node.pumpTimer <= 0) node.isPumping = false;
      if (node.dumpTimer <= 0) node.isDumping = false;

      // Apply damping
      node.vx *= this.damping;
      node.vy *= this.damping;

      // Clamp velocity
      const speed = Math.sqrt(node.vx * node.vx + node.vy * node.vy);
      if (speed > this.maxVelocity) {
        node.vx = (node.vx / speed) * this.maxVelocity;
        node.vy = (node.vy / speed) * this.maxVelocity;
      }

      // Update position
      node.x += node.vx;
      node.y += node.vy;

      // Boundary containment (elastic bounce)
      const minX = pad + node.radius;
      const maxX = this.width - pad - node.radius;
      const minY = pad + node.radius;
      const maxY = this.height - pad - node.radius;

      if (node.x < minX) {
        node.x = minX;
        node.vx = Math.abs(node.vx) * 0.5;
      } else if (node.x > maxX) {
        node.x = maxX;
        node.vx = -Math.abs(node.vx) * 0.5;
      }

      if (node.y < minY) {
        node.y = minY;
        node.vy = Math.abs(node.vy) * 0.5;
      } else if (node.y > maxY) {
        node.y = maxY;
        node.vy = -Math.abs(node.vy) * 0.5;
      }
    }
  }
}
