"use client";

import type { HTMLMotionProps } from "framer-motion";
import { motion } from "framer-motion";

type MotionRevealProps = HTMLMotionProps<"div">;

export function MotionReveal({ children, ...props }: MotionRevealProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: "easeOut" }}
      {...props}
    >
      {children}
    </motion.div>
  );
}
