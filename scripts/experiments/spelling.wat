(module
 (memory (export "memory") 1)
 ;; Input at zero, trigram costs at 256. a and b start as boundary symbols.
 (func (export "sum") (param $n i32) (result i32)
  (local $a i32)(local $b i32)(local $c i32)(local $i i32)(local $sum i32)
  (loop $next
   (local.set $c (select (i32.const 27)
     (i32.sub (i32.load8_u (local.get $i)) (i32.const 96))
     (i32.eq (local.get $i) (local.get $n))))
   (local.set $sum (i32.add (local.get $sum)
    (i32.load8_u offset=256 (i32.add (local.get $c)
     (i32.mul (i32.const 28) (i32.add (local.get $b) (i32.mul (local.get $a) (i32.const 28))))))))
   (local.set $a (local.get $b))(local.set $b (local.get $c))
   (br_if $next (i32.le_u (local.tee $i (i32.add (local.get $i)(i32.const 1))) (local.get $n))))
  (local.get $sum)))
