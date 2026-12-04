export type PackingPart = {
  id: string
  name: string
  url?: string
  thumbnail?: string
  source?: string
  outline: string
  gripHalfWidth: number
  gripHalfLength: number
  restHeight: number
}

export const PACKING_PARTS: PackingPart[] = [
  {
    id: 'bracket',
    name: 'Moulded bracket',
    outline:
      'M-25 65H25L32 55V33L17 25V-28L29-35V-61L23-67H-23L-29-61V-35L-17-28V25L-32 33V55Z M10 46a10 10 0 1 0-20 0a10 10 0 1 0 20 0Z M10-49a10 10 0 1 0-20 0a10 10 0 1 0 20 0Z',
    gripHalfWidth: 0.018,
    gripHalfLength: 0.052,
    restHeight: 0.027,
  },
  {
    id: 'pipe-elbow',
    name: 'Threaded pipe elbow',
    url: '/packing-parts/pipe-elbow.glb',
    thumbnail: '/packing-parts/pipe-elbow.png',
    source:
      'https://huggingface.co/datasets/nvidia/USDCraft-10K/blob/main/rigid/industrial_warehouse_construction_energy/R455_pipe_elbow_fitting/02_threaded_90_degree_elbow/physx/02_threaded_90_degree_elbow.usdc',
    outline:
      'M-17.3 0L-16.5 9L-15.4 13.3L-11.9 21.6L-6.9 29.1L-0.1 36.3L-5.6 41.8L0.7 48.1L36.2 12.5L30 6.3L24.5 11.8L19.2 6.2L17.8 3.3L17.3 -0L17.8 -3.3L19.2 -6.2L24.5 -11.8L30 -6.3L36.2 -12.5L0.7 -48.1L-5.6 -41.8L-0 -36.3L-6.9 -29.1L-11.9 -21.6L-15.4 -13.3L-16.5 -9Z',
    gripHalfWidth: 0.01734,
    gripHalfLength: 0.02,
    restHeight: 0.02176,
  },
  {
    id: 'ball-bearing',
    name: 'Open ball bearing',
    url: '/packing-parts/ball-bearing.glb',
    thumbnail: '/packing-parts/ball-bearing.png',
    source:
      'https://huggingface.co/datasets/nvidia/USDCraft-10K/blob/main/rigid/industrial_warehouse_construction_energy/R465_ball_bearing/01_open_ball_bearing/physx/01_open_ball_bearing.usdc',
    outline:
      'M-29.9 -2.1L-29.7 4.4L-28.2 10.1L-25.7 15.4L-22.2 20.1L-17.9 24.1L-12.8 27.1L-7.3 29.1L-1.5 30L4.4 29.7L10.1 28.2L15.4 25.7L20.1 22.2L24.1 17.9L27.1 12.8L29.1 7.3L30 1.5L29.7 -4.4L28.2 -10.1L25.7 -15.4L22.2 -20.1L17.9 -24.1L12.8 -27.1L7.3 -29.1L1.5 -30L-4.4 -29.7L-10.1 -28.2L-15.4 -25.7L-20.1 -22.2L-24.1 -17.9L-27.1 -12.8L-29.1 -7.3ZM4.2 25.1L-4.2 25.1L-1.6 22.5L1.6 22.5L2.3 23.6L3.1 24.5ZM-1.1 19.8L-2.4 16.6L2.4 16.6L1.1 19.8ZM0 12.5L-4.8 11.6L-8.8 8.8L-11.6 4.8L-12.5 0L-11.6 -4.8L-8.8 -8.8L-4.8 -11.6L-0 -12.5L4.8 -11.6L8.8 -8.8L11.6 -4.8L12.5 0L11.6 4.8L8.8 8.8L4.8 11.6ZM2.4 -16.6L-2.4 -16.6L-1.1 -19.8L1.1 -19.8ZM1.6 -22.5L-1.6 -22.5L-4.2 -25.1L0 -25.5L4.2 -25.1ZM-15.2 20.5L-18.2 17.9L-14.5 17.3L-11.9 19.2L-11.4 22.8ZM-16 -17.9L-18.2 -17.9L-15.2 -20.5L-11.4 -22.8L-11.9 -19.2L-14.5 -17.3ZM-19.1 5L-16.6 2.8L-15.1 7.5L-18.5 7.1ZM-19.1 -5L-18.5 -7.1L-15.1 -7.5L-16.6 -2.8L-17.8 -4.3ZM-22.6 11.8L-24.4 7.4L-25.2 3.8L-23.6 5L-21.9 5.4L-20.9 8.5ZM-21.9 -5.4L-25.2 -3.8L-22.6 -11.8L-20.9 -8.5ZM-12.5 15.3L-11.7 12L-7.8 14.9L-10.7 16.6ZM-11.7 -12L-12.5 -15.3L-11 -16.5L-7.8 -14.9ZM-5.2 26.4L-5.2 26.4L-5.7 28.8ZM18.2 17.9L11.4 22.8L11.9 19.2L14.5 17.3ZM14.5 -17.3L11.9 -19.2L11.4 -22.8L15.2 -20.5L18.2 -17.9ZM7.8 14.9L11.7 12L12.5 15.3L10.7 16.6ZM5.2 26.4L5.7 28.8L5.2 26.4ZM7.8 -14.9L10.7 -16.6L12.5 -15.3L11.7 -12ZM5.2 -26.4L5.2 -26.4L5.7 -28.8ZM18.5 7.1L15.1 7.5L16.6 2.8L19.1 5ZM19.1 -5L16.6 -2.8L15.1 -7.5L18.5 -7.1ZM22.6 11.8L20.9 8.5L21.9 5.4L23.6 5L25.2 3.8ZM21.9 -5.4L20.9 -8.5L22.6 -11.8L25.2 -3.8L23.6 -5Z',
    gripHalfWidth: 0.03,
    gripHalfLength: 0.017,
    restHeight: 0.008,
  },
  {
    id: 'proximity-sensor',
    name: 'Right-angle proximity sensor',
    url: '/packing-parts/proximity-sensor.glb',
    thumbnail: '/packing-parts/proximity-sensor.png',
    source:
      'https://huggingface.co/datasets/nvidia/USDCraft-10K/blob/main/rigid/industrial_warehouse_construction_energy/R463_proximity_sensor/10_right_angle_head_proximity_sensor_8_x_4_x_4_cm_i/physx/10_right_angle_head_proximity_sensor_8_x_4_x_4_cm_i.usdc',
    outline:
      'M-15 -26.5L-14.7 39.1L-14.4 39.5L-14 39.8L-13.2 40L24.1 39.7L25 38.2L25 9.6L23.7 8.1L16.4 8L15.1 6.7L14.7 -27.1L13.4 -28L7.2 -28L7.2 -29.5L6 -29.5L6.3 -39.2L5.4 -40L-5.4 -40L-6.3 -39.2L-6 -29.5L-7.2 -29.5L-7.2 -28L-13.6 -28ZM0.3 32.2L-1.8 31.6L-2.8 29.5L-2.7 18L-1.7 16.4L-0.1 15.8L1.9 16.5L2.8 18.5L2.7 29.9L1.9 31.5ZM1 -1.9L-1.5 -2.2L-2.7 -4.2L-2.7 -15.9L-1.9 -17.5L-0.3 -18.2L1.7 -17.6L2.7 -15.8L2.7 -4.2L2.1 -2.7Z',
    gripHalfWidth: 0.015,
    gripHalfLength: 0.021,
    restHeight: 0.02,
  },
]

export function getPart(id?: string): PackingPart {
  return PACKING_PARTS.find((part) => part.id === id) ?? PACKING_PARTS[0]
}
